import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {hashSessionToken,generateTenantSessionToken,hashTenantSessionToken} from "../src/core/auth/session.ts";
import {TWITCH_AUTOMOD_REVIEW_TYPES,deriveTwitchAutoModReviewSecret,verifyTwitchAutoModReviewEvent,reviewCallback} from "../src/core/twitch-automod-review-eventsub.ts";
import {acceptVerifiedAutoModReview,readAutoModReview,decideAutoModReview,mutateAutoModReviewSubscription,purgeTwitchAutoModReview} from "../src/core/twitch-automod-review.ts";
import {adminTwitchAutoModReviewRoute,twitchAutoModReviewWebhookRoute} from "../src/routes/integrations/twitch-automod-review.ts";

const [hold,update]=TWITCH_AUTOMOD_REVIEW_TYPES;
const origin="https://creator.test",site="site-default",channel="100",now=Date.parse("2026-12-06T10:00:00Z");
const base=origin+"/api/integrations/twitch/automod-review";
const gens=["00000000-0000-4000-8000-000000000001","00000000-0000-4000-8000-000000000002"];
const scope="moderator:manage:automod";
const secretText="<script>PRIVATE_CHAT</script>\u202e🌩";
const migration=readFileSync(new URL("../scripts/pending/0052_twitch_automod_review.sql",import.meta.url),"utf8");
async function setup(t,seedSubs=true){
 const sql=new DatabaseSync(":memory:");sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'active',name TEXT NOT NULL DEFAULT 'Creator');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,scopes_json TEXT,status TEXT,
 access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,refresh_lock_token TEXT);
 CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('creator.test','site-default','verified','2026-01-01'),('second.test','site-b','verified','2026-01-01');
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 INSERT INTO sites(id,status) VALUES ('site-default','active'),('site-b','active');
 INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1);
 INSERT INTO site_memberships VALUES ('admin','site-default','admin','active'),('viewer','site-default','viewer','active');
 INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,scopes_json,status) VALUES ('owner-a','site-default','100','["moderator:manage:automod"]','connected'),('owner-b','site-b','200','["moderator:manage:automod"]','connected');`);
 sql.exec(migration);sql.exec(migration);
 t.after(()=>sql.close());
 for(const user of ["admin","viewer"])sql.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(user+"-session"),user,"2099-01-01T00:00:00.000Z");
 let lane=Promise.resolve();
 const db={prepare(q){const bound=(args=[])=>({bind:(...args)=>bound(args),async first(){db.beforeFirst?.(q,args);return sql.prepare(q).get(...args)??null;},async all(){return {results:sql.prepare(q).all(...args)};},async run(){db.beforeRun?.(q,args);return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}};}});return bound();},
 async batch(rows){const job=lane.then(async()=>{sql.exec("BEGIN");try{const results=[];for(const r of rows)results.push(await r.run());sql.exec("COMMIT");return results;}catch(e){sql.exec("ROLLBACK");throw e;}});lane=job.catch(()=>{});return job;}};
 const env={DB:db,SITE_MEMBERSHIP_ENFORCEMENT:"enabled",TWITCH_AUTOMOD_REVIEW_ENABLED:"enabled",TWITCH_EVENTSUB_SECRET:"auto-mod-test-secret",TWITCH_CLIENT_ID:"test-client",TWITCH_CLIENT_SECRET:"test-client-secret",TWITCH_TOKEN_ENCRYPTION_KEY:"test-encryption-key-must-be-longer-than-thirty-two"};
 const actor={userId:"admin",sessionHash:await hashSessionToken("admin-session")};
 for(const [sid,token] of [[site,"owner-user-token"],["site-b","second-user-token"]]){
  const a=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,token),r=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"refresh-"+token);
  sql.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,access_token_expires_at=? WHERE site_id=?")
  .run(a.ciphertext,a.iv,r.ciphertext,r.iv,"2099-01-01T00:00:00.000Z",sid);
 }
 const ports={now:()=>now,ownerToken:async(e,s,u,c)=>{assert.equal(e,env);assert.equal(s,site);assert.equal(u,"admin");assert.equal(c,"owner-a");return "owner-user-token";},
 appToken:async()=> "test-app-token"};
 const seed=(type,index,opts={})=>sql.prepare("INSERT INTO twitch_automod_review_subscriptions VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(site,type,"owner-a",channel,opts.id===undefined?"sub-"+index:opts.id,gens[index],reviewCallback(origin,gens[index]),opts.status??"enabled",now-1000,opts.status==="registering"?null:now-1000,0);
 if(seedSubs){seed(hold,0);seed(update,1);}
 const rows=()=>sql.prepare("SELECT * FROM twitch_automod_review_inbox ORDER BY review_id").all();
 const fetchSub=type=>sql.prepare("SELECT * FROM twitch_automod_review_subscriptions WHERE event_type=?").get(type);
 return {sql,env,ports,rows,seed,fetchSub,db,actor};
}
function providerSub(type,opts={}){
 const index=type===hold?0:1;
 return {id:"sub-"+index,type,version:"2",status:"enabled",condition:{broadcaster_user_id:channel,moderator_user_id:channel},
 transport:{method:"webhook",callback:reviewCallback(origin,gens[index])},...opts};
}
function payload(type,id="held-1",opts={}){
 return {subscription:providerSub(type),event:{message_id:id,broadcaster_user_id:channel,broadcaster_user_name:"PRIVATE_BROADCASTER",
 user_id:"999001",user_login:"PRIVATE_LOGIN",user_name:"PRIVATE_USER",moderator_user_id:"999002",moderator_user_name:"PRIVATE_MOD",
 held_at:new Date(now-100).toISOString(),reason:"automod",automod:{category:"aggression",level:3,boundaries:[{start_pos:0,end_pos:10}]},
 message:{text:secretText,fragments:[{type:"text",text:secretText}]},...(type===update?{status:"denied"}:{}),...opts}};
}
async function signed(env,body,{siteId=site,delivery="delivery-"+body.subscription.type.replaceAll(".","-"),sentAt=now,kind="notification",mutateRaw,secretOverride,versionOverride,url=body.subscription.transport.callback}={}){
 const type=body.subscription.type,gen=new URL(url).searchParams.get("generation"),stamp=new Date(sentAt).toISOString();
 const secret=secretOverride??await deriveTwitchAutoModReviewSecret(env,siteId,type,gen),raw=JSON.stringify(body);
 return new Request(url,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,
 "Twitch-Eventsub-Message-Signature":"sha256="+createHmac("sha256",secret).update(delivery+stamp+raw).digest("hex"),
 "Twitch-Eventsub-Message-Type":kind,"Twitch-Eventsub-Subscription-Type":type,"Twitch-Eventsub-Subscription-Version":versionOverride??"2"},body:mutateRaw?mutateRaw(raw):raw});
}
async function deliver(f,b,opts={},time=now,target=site){return twitchAutoModReviewWebhookRoute(await signed(f.env,b,opts),f.env,target,time);}
const admin=(body,who="admin",originHeader=origin)=>new Request(base,{method:body===undefined?"GET":"POST",headers:{Cookie:"sanci9517_session="+who+"-session",Origin:originHeader,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});

test("signed hold is encrypted, privacy-minimal, tenant isolated, deduped and display-only until confirmed",async t=>{
 const f=await setup(t);
 assert.equal((await deliver(f,payload(hold))).status,204);
 assert.equal((await deliver(f,payload(hold))).status,204);
 assert.equal(f.rows().length,1);
 const row=f.rows()[0];assert.equal(row.state,"pending");assert.ok(row.sealed_text&&row.sealed_iv);
 assert.doesNotMatch(JSON.stringify(row),/PRIVATE|999001|999002|aggression.*script/);
 const data=await readAutoModReview(f.env,site,f.actor,now);
 assert.equal(data.canReview,true);assert.equal(data.items.length,1);assert.equal(data.items[0].canDecide,true);
 assert.equal(data.items[0].text,"<script>PRIVATE_CHAT</script>\\u{202E}🌩");
 assert.doesNotMatch(JSON.stringify(data),/owner-a|sub-0|held-1|999001|sealed_text|PRIVATE_LOGIN/);
 await assert.rejects(readAutoModReview(f.env,"site-b",f.actor,now),/AUTHORIZATION_FAILED/);
 assert.equal((await adminTwitchAutoModReviewRoute(admin(undefined,"viewer"),f.env,site,f.ports)).status,403);
 assert.equal((await adminTwitchAutoModReviewRoute(admin(undefined),f.env,"site-b",f.ports)).status,403);
 assert.equal((await adminTwitchAutoModReviewRoute(admin(undefined),f.env,site,f.ports)).status,200);
 for(const body of [{action:"decide",reviewId:row.review_id,decision:"ALLOW",confirmed:false},{action:"decide",reviewId:"held-1",decision:"ALLOW",confirmed:true},
 {action:"decide",reviewId:row.review_id,decision:"ALLOW",confirmed:true,broadcasterId:channel}])
 assert.equal((await adminTwitchAutoModReviewRoute(admin(body),f.env,site,f.ports)).status,400);
 assert.equal((await adminTwitchAutoModReviewRoute(admin({action:"decide",reviewId:row.review_id,decision:"ALLOW",confirmed:true},"admin","https://foreign.test"),f.env,site,f.ports)).status,403);
});
test("reject forged body, cross-site, stale, wrong condition/version/ID; ignore unready or old holds",async t=>{
 const f=await setup(t),b=payload(hold);
 for(const opts of [{mutateRaw:x=>x.replace("PRIVATE_CHAT","CHANGED")},{siteId:"site-b"},{versionOverride:"1"},{sentAt:now-600001},{sentAt:now+30001},{secretOverride:f.env.TWITCH_EVENTSUB_SECRET}])
  assert.equal((await deliver(f,b,opts)).status,403);
 assert.equal((await deliver(f,{...b,subscription:providerSub(hold,{condition:{broadcaster_user_id:channel,moderator_user_id:"999"}})})).status,403);
 assert.equal((await deliver(f,{...b,subscription:providerSub(hold,{id:"foreign-sub"})})).status,403);
 assert.equal((await deliver(f,payload(hold,"bad",{broadcaster_user_id:"999"}))).status,403);
 await assert.rejects(acceptVerifiedAutoModReview(f.env,{kind:"hold",siteId:site},now),/INVALID_EVENT/);
 f.sql.exec("UPDATE twitch_automod_review_subscriptions SET status='webhook_callback_verification_pending' WHERE event_type='automod.message.update'");
 assert.equal((await deliver(f,b)).status,204);assert.equal(f.rows().length,0);
 f.sql.prepare("UPDATE twitch_automod_review_subscriptions SET status='enabled',enabled_at_ms=? WHERE event_type=?").run(now,update);
 assert.equal((await deliver(f,b)).status,204);assert.equal(f.rows().length,0,"cannot replay hold before both subscriptions enabled");
 f.sql.prepare("UPDATE twitch_automod_review_subscriptions SET enabled_at_ms=? WHERE event_type=?").run(now-1000,update);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'");
 await deliver(f,b);assert.equal(f.rows().length,0);
});
test("update-before-hold tombstone, duplicate and external moderators never resurrect review",async t=>{
 const f=await setup(t);
 assert.equal((await deliver(f,payload(update))).status,204);
 assert.equal(f.rows()[0].state,"denied");
 assert.equal((await deliver(f,payload(hold))).status,204);assert.equal(f.rows().length,1);
 assert.equal(f.rows()[0].sealed_text,null);
 assert.equal((await deliver(f,payload(hold,"held-2"),{delivery:"held2"})).status,204);
 assert.equal((await deliver(f,payload(update,"held-2",{status:"approved"}),{delivery:"update2",sentAt:now+10},now+10)).status,204);
 const row=f.rows().find(i=>i.provider_message_id==="held-2");assert.equal(row.state,"approved");assert.equal(row.sealed_text,null);
 await deliver(f,payload(update,"held-2",{status:"denied"}),{delivery:"older-update",sentAt:now+5},now+20);
 assert.equal(f.rows().find(i=>i.provider_message_id==="held-2").state,"approved");
 assert.doesNotMatch(JSON.stringify(f.rows()),/PRIVATE|999001|999002/);
});
test("challenge exact generation and provider identity, confirm both official v2 subscriptions and revoke",async t=>{
 const f=await setup(t,false),remote=new Map(),calls=[];
 f.ports.fetcher=async (url,init)=>{
  calls.push([init.method,url.toString()]);assert.equal(init.headers.Authorization,"Bearer test-app-token");
  if(init.method==="POST"){const body=JSON.parse(init.body);assert.deepEqual(body.condition,{broadcaster_user_id:channel,moderator_user_id:channel});assert.equal(body.version,"2");
   assert.match(body.transport.secret,/^[a-f0-9]{64}$/);const sub={id:"provider-"+body.type.replaceAll(".","-"),type:body.type,version:"2",status:"webhook_callback_verification_pending",condition:body.condition,transport:{method:"webhook",callback:body.transport.callback}};remote.set(sub.id,sub);
   return Response.json({data:[sub],pagination:{}},{status:202});}
  const id=url.searchParams.get("subscription_id")??url.searchParams.get("id");
  if(init.method==="GET")return Response.json({data:remote.has(id)?[remote.get(id)]:[],pagination:{}});
  assert.equal(init.method,"DELETE");remote.delete(id);return new Response(null,{status:204});
 };
 for(const type of [hold,update]){
  const result=await mutateAutoModReviewSubscription(f.env,site,f.actor,origin,"subscribe",type,f.ports);
  assert.equal(result.status,"webhook_callback_verification_pending");
  const s=f.fetchSub(type),sub=remote.get(s.provider_subscription_id);
  const challenge={subscription:sub,challenge:"provider-challenge"};
  const res=await deliver(f,challenge,{kind:"webhook_callback_verification"});assert.equal(res.status,200);assert.equal(await res.text(),"provider-challenge");
  assert.equal((await deliver(f,{...challenge,subscription:{...sub,id:"different"}},{kind:"webhook_callback_verification"})).status,403);
  sub.status="enabled";
 }
 assert.equal((await readAutoModReview(f.env,site,f.actor,now)).canReview,true);
 const h=f.fetchSub(hold),b=payload(hold,"new-held",{held_at:new Date(now).toISOString()});b.subscription=remote.get(h.provider_subscription_id);
 assert.equal((await deliver(f,b)).status,204);assert.equal(f.rows().length,1);
 const rev={subscription:{...b.subscription,status:"authorization_revoked"}};
 assert.equal((await deliver(f,rev,{kind:"revocation",delivery:"revoke"})).status,204);
 assert.equal(f.rows()[0].state,"expired");assert.equal(f.rows()[0].sealed_text,null);
 assert.equal((await readAutoModReview(f.env,site,f.actor,now)).canReview,false);
 assert.equal((await mutateAutoModReviewSubscription(f.env,site,f.actor,origin,"unsubscribe",hold,f.ports)).status,"not_registered");
 assert.equal(calls.filter(x=>x[0]==="DELETE").length,1);assert.equal(f.fetchSub(hold),undefined);
});
test("manual race claims once, audits before Twitch, no retries after uncertain response",async t=>{
 const f=await setup(t);await deliver(f,payload(hold));
 const row=f.rows()[0],called=[];
 f.ports.manage=async args=>{called.push(args);assert.equal(f.rows()[0].state,"dispatching");assert.equal(f.rows()[0].sealed_text,null);
 assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM audit_log").get().n,1);
 throw Error("TWITCH_MODERATION_EXTRA_RESULT_UNCONFIRMED");};
 const actions=await Promise.allSettled([decideAutoModReview(f.env,site,f.actor,row.review_id,"ALLOW",f.ports),decideAutoModReview(f.env,site,f.actor,row.review_id,"DENY",f.ports)]);
 assert.equal(called.length,1);assert.equal(actions.filter(r=>r.status==="fulfilled").length,1);
 assert.equal(called[0].held.messageId,"held-1");assert.equal(called[0].broadcasterId,channel);assert.equal(called[0].moderatorId,channel);assert.equal(called[0].accessToken,"owner-user-token");
 assert.equal(f.rows()[0].state,"uncertain");
 await assert.rejects(decideAutoModReview(f.env,site,f.actor,row.review_id,"ALLOW",f.ports),/CONFLICT/);
 assert.equal(called.length,1);assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM audit_log").get()),/PRIVATE|held-1|owner-a|owner-user-token|999001/);
 await deliver(f,payload(update),{delivery:"signed-reconcile",sentAt:now+5},now+5);
 assert.equal(f.rows()[0].state,"denied");
});
test("fresh OAuth scope and current generation rechecked; signed update wins in-flight decision race",async t=>{
 const f=await setup(t);await deliver(f,payload(hold));let row=f.rows()[0],calls=0;
 const prior=f.ports.ownerToken;
 f.ports.ownerToken=async(...args)=>{const token=await prior(...args);f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'");return token;};
 f.ports.manage=async()=>{calls++;};
 await assert.rejects(decideAutoModReview(f.env,site,f.actor,row.review_id,"ALLOW",f.ports),/AUTHORIZATION_FAILED/);assert.equal(calls,0);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-default'").run(JSON.stringify([scope]));f.ports.ownerToken=prior;
 f.ports.manage=async()=>{calls++;await deliver(f,payload(update),{delivery:"signed-race",sentAt:now+5},now+5);};
 const res=await adminTwitchAutoModReviewRoute(admin({action:"decide",reviewId:row.review_id,decision:"ALLOW",confirmed:true}),f.env,site,f.ports);
 assert.equal(res.status,200);assert.equal((await res.json()).data.status,"denied");assert.equal(calls,1);
});
test("AES AAD tampering is never displayed or dispatched; expiry clears encrypted text and retention purges",async t=>{
 const f=await setup(t);
 await deliver(f,payload(hold));const row=f.rows()[0];f.sql.prepare("UPDATE twitch_automod_review_inbox SET provider_message_id='changed' WHERE review_id=?").run(row.review_id);
 const data=await readAutoModReview(f.env,site,f.actor,now);assert.equal(data.items[0].canDecide,false);assert.equal(data.items[0].text,undefined);
 await assert.rejects(decideAutoModReview(f.env,site,f.actor,row.review_id,"ALLOW",{...f.ports,manage:async()=>assert.fail("no dispatch")}),/CONFLICT/);
 await purgeTwitchAutoModReview(f.env,now+120001);assert.equal(f.rows()[0].state,"expired");assert.equal(f.rows()[0].sealed_text,null);
 await purgeTwitchAutoModReview(f.env,now+86400001);assert.equal(f.rows().length,0);
});
test("unconfirmed registration does not retry POST; exact explicit reconciliation discovers it",async t=>{
 const f=await setup(t,false);let remote,creates=0,clock=now;
 f.ports.now=()=>clock;
 f.ports.fetcher=async(url,init)=>{
  if(init.method==="POST"){creates++;const b=JSON.parse(init.body);remote={id:"remote-unknown",type:b.type,version:"2",status:"webhook_callback_verification_pending",condition:b.condition,transport:{method:"webhook",callback:b.transport.callback}};throw Error("lost");}
  assert.equal(init.method,"GET");assert.equal(url.searchParams.get("type"),hold);return Response.json({data:[remote],pagination:{}});
 };
 assert.equal((await mutateAutoModReviewSubscription(f.env,site,f.actor,origin,"subscribe",hold,f.ports)).status,"uncertain");
 await assert.rejects(mutateAutoModReviewSubscription(f.env,site,f.actor,origin,"subscribe",hold,f.ports),/SUBSCRIPTION_EXISTS/);
 await assert.rejects(mutateAutoModReviewSubscription(f.env,site,f.actor,origin,"reconcile",hold,f.ports),/RECONCILE_LATER/);
 clock+=120001;
 assert.equal((await mutateAutoModReviewSubscription(f.env,site,f.actor,origin,"reconcile",hold,f.ports)).status,"webhook_callback_verification_pending");
 assert.equal(creates,1);assert.equal(f.fetchSub(hold).provider_subscription_id,"remote-unknown");
});
test("bounded inbox saturation blocks decisions through the entire missing update window",async t=>{
 const f=await setup(t);
 for(let i=0;i<80;i++)assert.equal((await deliver(f,payload(hold,"m-"+i),{delivery:"d-"+i})).status,204);
 assert.equal(f.rows().length,80);
 assert.equal((await deliver(f,payload(update,"update-before-hold"),{delivery:"missing-update"})).status,204);
 assert.equal(f.rows().length,80);
 const state=await readAutoModReview(f.env,site,f.actor,now);assert.equal(state.canReview,false);assert.ok(state.blockedUntilMs>=now+150000);
 assert.ok(state.items.every(i=>i.canDecide===false&&i.text===undefined));
 await assert.rejects(decideAutoModReview(f.env,site,f.actor,f.rows()[0].review_id,"DENY",{...f.ports,manage:async()=>assert.fail("no dispatch")}),/CONFLICT/);
 assert.equal((await deliver(f,payload(hold,"update-before-hold"),{delivery:"late-hold-delivery"})).status,204);assert.equal(f.rows().length,80);
});
test("signed provider anomaly cannot leave matching held message actionable",async t=>{
 const f=await setup(t);
 await deliver(f,payload(hold,"hold-x"),{delivery:"hold-x"});
 const row=f.rows()[0];
 await deliver(f,payload(update,"hold-x",{held_at:new Date(now-101).toISOString()}),{delivery:"update-x"});
 assert.equal(f.rows()[0].state,"uncertain");assert.equal(f.rows()[0].sealed_text,null);
 await assert.rejects(decideAutoModReview(f.env,site,f.actor,row.review_id,"ALLOW",{...f.ports,manage:async()=>assert.fail("no dispatch")}),/CONFLICT/);
});
test("observed owner scope gap revokes generations and scrubs private text without provider mutation",async t=>{
 const f=await setup(t);await deliver(f,payload(hold));
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'");
 await deliver(f,payload(update),{delivery:"scope-gap"});
 assert.equal(f.rows()[0].sealed_text,null);assert.equal(f.rows()[0].state,"expired");
 assert.equal(f.fetchSub(hold).status,"revoked");assert.equal(f.fetchSub(update).status,"revoked");
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-default'").run(JSON.stringify([scope]));
 await deliver(f,payload(hold,"new-held"),{delivery:"new-held"});
 assert.equal(f.rows().length,1);assert.equal((await readAutoModReview(f.env,site,f.actor,now)).canReview,false);
});
test("audit failure rolls back dispatch and never calls Twitch",async t=>{
 const f=await setup(t);await deliver(f,payload(hold));let called=false;
 const row=f.rows()[0];f.db.beforeRun=q=>{if(q.includes("INSERT INTO audit_log"))throw Error("audit-unavailable");};
 await assert.rejects(decideAutoModReview(f.env,site,f.actor,row.review_id,"ALLOW",{...f.ports,manage:async()=>{called=true;}}),/audit-unavailable/);
 assert.equal(called,false);assert.equal(f.rows()[0].state,"pending");assert.ok(f.rows()[0].sealed_text);
});

test("tenant-bound host cookies, same held provider message ID in two sites, and expected broadcaster confirmation isolate every review and effect",async t=>{
 const f=await setup(t);
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",TWITCH_TENANT_MANAGEMENT_READ_READY:"enabled",TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:"enabled",TWITCH_TENANT_MANAGEMENT_WRITE_READY:"enabled",TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"creator.test":site,"second.test":"site-b"})});
 f.sql.exec("INSERT INTO users VALUES ('second','second@test','Second','viewer',1); INSERT INTO site_memberships VALUES ('second','site-b','admin','active');");
 const secondGens=["00000000-0000-4000-8000-000000000003","00000000-0000-4000-8000-000000000004"];
 const secondOrigin="https://second.test",legacyToken="admin-session",tokens={admin:generateTenantSessionToken(),second:generateTenantSessionToken()};
 for(const [u,s,o] of [["admin",site,origin],["second","site-b",secondOrigin]])f.sql.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashTenantSessionToken(tokens[u],s,new Request(o)),u,"2099-01-01T00:00:00Z");
 const req=(u,o,body,cookie=tokens[u])=>new Request(o+"/api/integrations/twitch/automod-review",{method:body?"POST":"GET",headers:{Cookie:"sanci9517_session="+cookie,Origin:o,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
 const route=(u,s,o,body,cookie)=>adminTwitchAutoModReviewRoute(req(u,o,body,cookie),f.env,s,f.ports);
 for(const [idx,type] of [[0,hold],[1,update]])f.sql.prepare("INSERT INTO twitch_automod_review_subscriptions VALUES (?,?,?,?,?,?,?,?,?,?,?)")
 .run("site-b",type,"owner-b","200","second-sub-"+idx,secondGens[idx],reviewCallback(secondOrigin,secondGens[idx]),"enabled",now-1000,now-1000,0);
 assert.equal((await deliver(f,payload(hold))).status,204);
 const second=payload(hold,"held-1");second.subscription=providerSub(hold,{id:"second-sub-0",condition:{broadcaster_user_id:"200",moderator_user_id:"200"},transport:{method:"webhook",callback:reviewCallback(secondOrigin,secondGens[0])}});
 second.event.broadcaster_user_id="200";second.event.message={text:"PRIVATE_SECOND",fragments:[{type:"text",text:"PRIVATE_SECOND"}]};
 assert.equal((await deliver(f,second,{siteId:"site-b"},now,"site-b")).status,204);
 const rows=f.rows(),a=rows.find(x=>x.site_id===site),b=rows.find(x=>x.site_id==="site-b");
 assert.ok(a&&b); // Colliding provider message IDs remain tenant-scoped.
 const A=await route("admin",site,origin),B=await route("second","site-b",secondOrigin);
 assert.equal(A.status,200);assert.equal(B.status,200);
 const ad=(await A.json()).data,bd=(await B.json()).data;
 assert.equal(ad.broadcasterId,"100");assert.equal(bd.broadcasterId,"200");
 assert.equal(ad.items[0].reviewId,a.review_id);assert.equal(bd.items[0].reviewId,b.review_id);
 assert.match(ad.items[0].text,/PRIVATE_CHAT/);assert.equal(bd.items[0].text,"PRIVATE_SECOND");
 assert.doesNotMatch(JSON.stringify(ad),/PRIVATE_SECOND|second-user-token/);assert.doesNotMatch(JSON.stringify(bd),/PRIVATE_CHAT|owner-user-token/);
 assert.equal((await route("admin","site-b",secondOrigin)).status,401);
 assert.equal((await route("second","site-b",origin)).status,401);
 assert.equal((await route("second","site-b",secondOrigin,undefined,legacyToken)).status,401);
 let calls=0;
 f.ports.ownerToken=async(_e,s,u,c)=>{assert.deepEqual([s,u,c],["site-b","second","owner-b"]);return "second-user-token";};
 f.ports.manage=async args=>{calls++;assert.equal(args.broadcasterId,"200");assert.equal(args.moderatorId,"200");assert.equal(args.held.messageId,"held-1");assert.equal(args.accessToken,"second-user-token");};
 const decision={action:"decide",reviewId:b.review_id,decision:"ALLOW",confirmed:true};
 assert.equal((await route("second","site-b",secondOrigin,decision)).status,400);
 assert.equal((await route("second","site-b",secondOrigin,{...decision,expectedBroadcasterId:"100"})).status,409);
 assert.equal((await route("second","site-b",secondOrigin,{...decision,reviewId:a.review_id,expectedBroadcasterId:"200"})).status,409);
 assert.equal(calls,0);
 assert.equal((await route("second","site-b",secondOrigin,{...decision,expectedBroadcasterId:"200"})).status,200);
 assert.equal(calls,1);assert.equal(f.rows().find(x=>x.site_id===site).state,"pending");
});
test("atomic final GET snapshot refuses held plaintext after session, membership, connection or event changes",async t=>{
 for(const mutate of [
  f=>f.sql.prepare("DELETE FROM sessions WHERE token_hash=?").run(f.actor.sessionHash),
  f=>f.sql.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='admin'"),
  f=>f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'"),
  f=>f.sql.exec("UPDATE twitch_automod_review_inbox SET state='denied',sealed_text=NULL,sealed_iv=NULL WHERE site_id='site-default'")
 ]){
  const f=await setup(t);await deliver(f,payload(hold));let snapshots=0;
  f.db.beforeFirst=q=>{if(q.includes("AS inboxJson")&&++snapshots===2)mutate(f);};
  const r=await adminTwitchAutoModReviewRoute(admin(undefined),f.env,site,f.ports);
  assert.ok([403,409].includes(r.status));assert.doesNotMatch(await r.text(),/PRIVATE_CHAT|sealed_text|owner-user-token/);
 }
});
test("revocation at exact final decision guard or provider completion cannot dispatch/disclose with a stale session",async t=>{
 for(const phase of ["before","after"]){
  const f=await setup(t);await deliver(f,payload(hold));let calls=0;
  const revoke=()=>f.sql.prepare("DELETE FROM sessions WHERE token_hash=?").run(f.actor.sessionHash);
  f.db.beforeFirst=q=>{if(phase==="before"&&q.includes("SELECT provider_message_id FROM")&&q.includes("decision_nonce"))revoke();};
  f.ports.manage=async()=>{calls++;if(phase==="after")revoke();};
  const r=await adminTwitchAutoModReviewRoute(admin({action:"decide",reviewId:f.rows()[0].review_id,decision:"ALLOW",confirmed:true,expectedBroadcasterId:"100"}),f.env,site,f.ports);
  assert.equal(r.status,403);assert.equal(calls,phase==="before"?0:1);
  assert.equal(f.rows()[0].state,phase==="before"?"rejected":"approved");
  assert.doesNotMatch(await r.text(),/PRIVATE_CHAT|approved|reviewId/);
 }
});
test("subscription writes fenced after audit and provider pre-read; revoked membership or credential rotation cannot mutate",async t=>{
 for(const action of ["subscribe","unsubscribe","reconcile"]){
  const f=await setup(t,action!=="subscribe");let writes=0,reads=0;
  f.ports.fetcher=async(_url,init)=>{
   if(init.method==="GET"){reads++;f.sql.exec("UPDATE site_memberships SET status='inactive' WHERE user_id='admin'");return Response.json({data:[providerSub(hold)],pagination:{}});}
   writes++;assert.fail("revoked actor must not reach Twitch mutation");
  };
  if(action==="subscribe")f.db.beforeFirst=q=>{
   if(q.includes("SELECT 1 AS authorized WHERE")&&q.includes("status='registering'"))f.sql.exec("UPDATE site_twitch_connections SET refresh_token_ciphertext='changed' WHERE site_id='site-default'");
  };
  const r=await adminTwitchAutoModReviewRoute(admin({action,type:hold,confirmed:true,expectedBroadcasterId:"100"}),f.env,site,f.ports);
  assert.equal(r.status,403);assert.equal(writes,0);assert.equal(reads,action==="subscribe"?0:1);
  assert.equal(f.fetchSub(hold).status,action==="subscribe"?"registering":"enabled");
 }
});

test('verified secondary callback domain and exact paired callback origins are fenced atomically',async t=>{
 const f=await setup(t);f.env.SITE_HOST_BINDINGS=JSON.stringify({'creator.test':'site-default','second.test':'site-b'});
 f.db.beforeRun=q=>{if(q.includes('INSERT INTO twitch_automod_review_inbox')){f.db.beforeRun=null;f.sql.exec("UPDATE site_domains SET status='revoked' WHERE hostname='creator.test'");}};
 assert.equal((await deliver(f,payload(hold),{delivery:'domain-revoked'})).status,204);
 assert.equal(f.rows().length,0,'domain change before the admission SQL must prevent persistence');
 f.sql.exec("UPDATE site_domains SET status='verified' WHERE hostname='creator.test'");
 assert.equal((await deliver(f,payload(hold),{delivery:'domain-restored'})).status,204);assert.equal(f.rows().length,1);
 const live=await readAutoModReview(f.env,site,{...f.actor,verifiedHostname:'creator.test'},now);assert.equal(live.items[0].canDecide,true);
 f.sql.prepare('UPDATE twitch_automod_review_subscriptions SET callback=? WHERE site_id=? AND event_type=?').run(reviewCallback('https://second.test',gens[1]),site,update);
 const drift=await readAutoModReview(f.env,site,{...f.actor,verifiedHostname:'creator.test'},now);assert.equal(drift.canReview,false);assert.equal(drift.subscriptions.find(s=>s.type===update).status,'other_host');assert.equal(drift.items[0].text,undefined);
 await assert.rejects(decideAutoModReview(f.env,site,{...f.actor,verifiedHostname:'creator.test'},live.items[0].reviewId,'ALLOW',f.ports),/CONFLICT/);
});
