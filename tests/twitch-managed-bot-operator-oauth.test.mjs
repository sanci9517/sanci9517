import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createManagedBotOperatorGrantStore } from "../src/core/twitch-managed-bot-operator-store.ts";
import { beginManagedOperatorOAuth,completeManagedOperatorOAuth,operatorOAuthConfig,readManagedOperatorState,quarantineManagedOperatorRefresh,MANAGED_OPERATOR_CALLBACK,MANAGED_OPERATOR_CONNECT } from "../src/core/twitch-managed-bot-operator-oauth.ts";
import { managedBotOperatorRoute } from "../src/routes/admin/managed-bot-operator.ts";
import { prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant,verifyStoredManagedBotGrant,inspectManagedBotGrantProfile,maintainStoredManagedBotGrant } from "../src/core/twitch-managed-bot-renewal.ts";
import { hashTwitchOAuthState,encryptTwitchToken } from "../src/core/twitch-crypto.ts";
const actor="operator-123",origin="https://example.test",redirect=origin+MANAGED_OPERATOR_CALLBACK,now=Date.parse("2030-01-01T00:00:00Z");
const base={TWITCH_CLIENT_ID:"testclient",TWITCH_CLIENT_SECRET:"test_secret",TWITCH_MANAGED_BOT_USER_ID:"1234567",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"test_operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_OPERATOR_USER_ID:actor,TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI:redirect,TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY:"enabled"};
const scopes=["user:read:chat","user:write:chat","user:bot"];
const moderationScopes=["user:read:moderated_channels","moderator:manage:warnings","moderator:manage:chat_messages","moderator:manage:banned_users"];
const enhancedScopes=[...scopes,...moderationScopes];
const profileState=(profile,ready,enable,disable)=>({grantProfile:profile,moderationGrantReady:ready,canEnableModeration:enable,canDisableModeration:disable,moderationRequiredScopes:moderationScopes});
function setup(){
  const sqlite=new DatabaseSync(":memory:");
  for(const name of ["0055_twitch_managed_bot_operator_grant.sql","0056_twitch_managed_bot_operator_oauth.sql"]){
    const migration=readFileSync(new URL("../scripts/pending/"+name,import.meta.url),"utf8");sqlite.exec(migration);sqlite.exec(migration);
  }
  sqlite.exec("CREATE TABLE audit_log (id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT)");
  const DB={prepare(sql){const stmt=sqlite.prepare(sql);const query=args=>({first:async()=>stmt.get(...args)??null,run:async()=>({success:true,meta:{changes:Number(stmt.run(...args).changes)}})});return {...query([]),bind:(...args)=>query(args)};}};
  return {sqlite,env:{...base,DB},store:createManagedBotOperatorGrantStore(DB)};
}
async function start(env){const result=await beginManagedOperatorOAuth(env,actor,now);assert.equal(result.code,"authorization_required");const url=new URL(result.authorizeUrl);assert.equal(url.origin,"https://id.twitch.tv");return url.searchParams;}
function provider(params,overrides={}){
  const calls=[];
  const fetcher=async(url,init)=>{
    calls.push([url,init.method]);
    assert.equal(init.redirect,"manual");
    if(url.endsWith("/token")){
      assert.equal(init.method,"POST");assert.equal(init.body.get("client_secret"),base.TWITCH_CLIENT_SECRET);
      assert.equal(init.body.get("redirect_uri"),redirect);assert.equal(init.body.get("code"),"testcode");
      assert.equal(await hashTwitchOAuthState(init.body.get("code_verifier")),params.get("code_challenge"));
      return Response.json({access_token:"access_token_abc",refresh_token:"refresh_token_abc",token_type:"bearer",...overrides.token});
    }
    assert.equal(url,"https://id.twitch.tv/oauth2/validate");assert.equal(init.method,"GET");
    assert.equal(init.headers.Authorization,"OAuth access_token_abc");
    return Response.json({client_id:"testclient",user_id:"1234567",login:"sanci_bot",scopes,expires_in:7200,...overrides.validation});
  };
  return {calls,fetcher};
}
test("operator OAuth is strictly opt-in, exact identity/redirect and hidden without setup",async()=>{
  for(const change of [{TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY:"true"},{TWITCH_MANAGED_BOT_SCHEMA_READY:undefined},{TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"env"},{TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI:"http://example.test"+MANAGED_OPERATOR_CALLBACK},{TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI:redirect+"?x=1"},{TWITCH_MANAGED_BOT_OPERATOR_USER_ID:undefined}]){
    const env={...base,...change};assert.equal(operatorOAuthConfig(env),null);assert.equal((await beginManagedOperatorOAuth(env,actor,now)).code,"unavailable");
    assert.equal((await managedBotOperatorRoute(new Request(origin+MANAGED_OPERATOR_CONNECT),env,"site-default")).status,404);
  }
  const {env,sqlite}=setup();
  assert.equal((await beginManagedOperatorOAuth(env,"other",now)).code,"unavailable");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM twitch_managed_bot_operator_oauth").get().n,0);
  assert.equal((await managedBotOperatorRoute(new Request(origin+MANAGED_OPERATOR_CONNECT),env,"other")).status,404);
  assert.equal((await managedBotOperatorRoute(new Request("https://evil.test"+MANAGED_OPERATOR_CONNECT),env,"site-default")).status,404);
  assert.equal((await managedBotOperatorRoute(new Request(origin+MANAGED_OPERATOR_CONNECT),env,"site-default")).status,404);
});
test("first grant is single-use, encrypted, exact bot and exact scopes, not activation",async()=>{
  const {env,sqlite,store}=setup(),params=await start(env);
  assert.equal(params.get("scope"),scopes.join(" "));assert.equal(params.get("code_challenge_method"),"S256");assert.equal(params.get("force_verify"),"true");
  const row=sqlite.prepare("SELECT * FROM twitch_managed_bot_operator_oauth").get();
  assert.equal(row.state_hash,await hashTwitchOAuthState(params.get("state")));assert.doesNotMatch(JSON.stringify(row),new RegExp(params.get("state")));
  assert.equal((await beginManagedOperatorOAuth(env,actor,now)).code,"attempt_pending");
  const {calls,fetcher}=provider(params);
  const r=await Promise.all([completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,now),completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,now)]);
  assert.deepEqual(r.sort(),["configured","failed"]);assert.equal(calls.length,2);
  assert.equal((await store.read()).status,"ready");assert.doesNotMatch(JSON.stringify(await store.read()),/access_token_abc|refresh_token_abc|test_secret/);
  assert.equal((await beginManagedOperatorOAuth(env,actor,now+600001)).code,"already_configured");
  assert.equal(await completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,now),"failed");assert.equal(calls.length,2);
});
test("wrong actor, state, expiry and tampered encrypted verifier cause zero provider requests",async()=>{
  const {env,sqlite,store}=setup(),params=await start(env);let calls=0;const fetcher=async()=>{calls++;throw Error("unexpected");};
  const state=params.get("state");
  assert.equal(await completeManagedOperatorOAuth(env,"other",state,"testcode",fetcher,now),"failed");
  assert.equal(await completeManagedOperatorOAuth(env,actor,"a".repeat(43),"testcode",fetcher,now),"failed");
  assert.equal(await completeManagedOperatorOAuth(env,actor,state,"testcode",fetcher,now+600000),"failed");
  sqlite.exec("UPDATE twitch_managed_bot_operator_oauth SET ciphertext='AAAA'");
  assert.equal(await completeManagedOperatorOAuth(env,actor,state,"testcode",fetcher,now),"failed");
  assert.equal(calls,0);assert.equal(await store.read(),null);
});
test("incorrect account, excessive scopes or provider failure never writes a grant; no retry",async()=>{
  for(const overrides of [{validation:{user_id:"999"}},{validation:{scopes:[...scopes,"moderation:read"]}},{token:{token_type:"not-bearer"}}]){
    const {env,store}=setup(),params=await start(env),{fetcher,calls}=provider(params,overrides);
    assert.equal(await completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,now),"failed");
    const count=calls.length;assert.equal(await completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,now),"failed");
    assert.equal(calls.length,count);assert.equal(await store.read(),null);
    assert.equal((await beginManagedOperatorOAuth(env,actor,now+599999)).code,"attempt_pending");
    assert.equal((await beginManagedOperatorOAuth(env,actor,now+600000)).code,"authorization_required");
  }
});
test("operator route requires matching authenticated admin, same-origin explicit confirmation and bounded body",async()=>{
  const {env,sqlite}=setup();
  sqlite.exec("CREATE TABLE users(id TEXT,email TEXT,display_name TEXT,role TEXT,is_active INTEGER); CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT); CREATE TABLE sites(id TEXT,status TEXT); INSERT INTO sites VALUES ('site-default','active')");
  for(const [id,role] of [[actor,"admin"],["tenant","admin"],["editor","editor"]]){
    sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run(id,id+"@test.invalid",id,role);
    sqlite.prepare("INSERT INTO sessions VALUES (?,?,?)").run(id,await hashTwitchOAuthState(id+"-session"),"2099-01-01T00:00:00Z");
  }
  const route=(id,method="GET",body,extra={})=>managedBotOperatorRoute(new Request(origin+MANAGED_OPERATOR_CONNECT,{method,headers:{Cookie:"sanci9517_session="+id+"-session",Origin:origin,"Content-Type":"application/json",...extra},...(body===undefined?{}:{body})}),env,"site-default");
  assert.equal((await route("tenant")).status,404);assert.equal((await route("editor")).status,404);
  assert.deepEqual(await (await route(actor)).json(),{configured:false,state:"missing",maintenanceEnabled:false,...profileState(null,false,true,false)});
  assert.equal((await route(actor,"POST",'{"confirm":true}',{Origin:"https://evil.test"})).status,403);
  assert.equal((await route(actor,"POST",'{"confirm":true}',{"Sec-Fetch-Site":"cross-site"})).status,403);
  for(const body of ['{"confirm":false}','{"confirm":true,"actor":"tenant"}'," ".repeat(129)+'{"confirm":true}'])assert.equal((await route(actor,"POST",body)).status,400);
  assert.equal((await route(actor,"POST",'{"confirm":true,"mode":"reauthorize"}')).status,409);
  const started=await route(actor,"POST",'{"confirm":true}');assert.equal(started.status,200);assert.equal((await started.json()).code,"authorization_required");
  assert.equal(started.headers.get("Cache-Control"),"no-store");assert.equal(started.headers.get("Referrer-Policy"),"no-referrer");
  assert.equal((await route(actor,"POST",'{"confirm":true}')).status,409);
});

test("staged setup is operator-only, redacted, GET-only and leaves all grants untouched",async()=>{
  const {env,sqlite}=setup();
  const staged={...env,SITE_MEMBERSHIP_ENFORCEMENT:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:undefined,TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY:undefined};
  sqlite.exec("CREATE TABLE users(id TEXT,email TEXT,display_name TEXT,role TEXT,is_active INTEGER); CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT); CREATE TABLE sites(id TEXT,status TEXT); CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT); INSERT INTO sites VALUES ('site-default','active')");
  for(const [id,role] of [[actor,"admin"],["tenant","admin"],["editor","editor"]]){
    sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run(id,id+"@test.invalid",id,role);
    sqlite.prepare("INSERT INTO sessions VALUES (?,?,?)").run(id,await hashTwitchOAuthState(id+"-session"),"2099-01-01T00:00:00Z");
    sqlite.prepare("INSERT INTO site_memberships VALUES (?,?,?,?)").run(id,"site-default",role,"active");
  }
  const route=(id,method="GET",path=MANAGED_OPERATOR_CONNECT,domain=origin,site="site-default",settings=staged)=>managedBotOperatorRoute(new Request(domain+path,{method,headers:{Cookie:"sanci9517_session="+id+"-session",Origin:domain,"Content-Type":"application/json"},...(method==="POST"?{body:'{"confirm":true}'}:{})}),settings,site);
  assert.equal((await route("tenant")).status,404);assert.equal((await route("editor")).status,404);assert.equal((await route("anonymous")).status,404);
  assert.equal((await route(actor,"GET",MANAGED_OPERATOR_CONNECT,"https://evil.test")).status,404);
  assert.equal((await route(actor,"GET",MANAGED_OPERATOR_CONNECT,origin,"site-other")).status,404);
  const report=await route(actor);assert.equal(report.status,200);assert.equal(report.headers.get("Cache-Control"),"no-store");assert.equal(report.headers.get("Referrer-Policy"),"no-referrer");
  const body=await report.json();assert.deepEqual(body,{state:"setup_staged",botUserId:"1234567",redirectUri:redirect,oauthEnabled:false});assert.doesNotMatch(JSON.stringify(body),/test_secret|test_operator_separate|operator-123|testclient/);
  assert.equal((await route(actor,"POST")).status,404);
  assert.equal((await route(actor,"GET",MANAGED_OPERATOR_CALLBACK+"?state=test&code=test")).status,404);
  assert.equal((await route(actor,"GET",MANAGED_OPERATOR_CONNECT,origin,"site-default",{...staged,TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:undefined})).status,404);
  sqlite.prepare("UPDATE site_memberships SET status='revoked' WHERE user_id=?").run(actor);assert.equal((await route(actor)).status,404);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_bot_operator_oauth").get().n,0);assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_bot_operator_grant").get().n,0);
});

const validProvider=async()=>Response.json({client_id:"testclient",user_id:"1234567",login:"sanci_bot",scopes,expires_in:7200});
async function failedGrant(env,store,status="uncertain",verifiedAt=now){
  const prepared=await prepareInitialManagedBotGrant(env,"old_access","old_refresh",validProvider,verifiedAt);
  assert.equal(prepared.code,"prepared");assert.equal(await store.compareAndSwap(null,prepared.row),true);
  if(status==="ready")return prepared.row;
  const claiming={...prepared.row,revision:2,status:"refreshing"};
  assert.equal(await store.compareAndSwap(1,claiming),true);
  if(status==="refreshing")return claiming;
  const failed={...claiming,revision:3,status};assert.equal(await store.compareAndSwap(2,failed),true);return failed;
}
test("explicit recovery only from frozen uncertain or reauthorization-required; stored exact generation advances",async()=>{
  for(const status of ["uncertain","reauthorization_required"]){
    const {env,store,sqlite}=setup(),old=await failedGrant(env,store,status),t=now+1000;
    assert.deepEqual(await readManagedOperatorState(env,t),{configured:true,state:status,maintenanceEnabled:false,...profileState("chat",false,true,false)});
    assert.equal((await beginManagedOperatorOAuth(env,actor,t)).code,"already_configured");
    const result=await beginManagedOperatorOAuth(env,actor,t,"reauthorize");assert.equal(result.code,"authorization_required");
    assert.equal((await beginManagedOperatorOAuth(env,actor,t,"reauthorize")).code,"attempt_pending");
    const params=new URL(result.authorizeUrl).searchParams;
    const {calls,fetcher}=provider(params);
    assert.equal(await completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,t),"configured");
    const updated=await store.read();assert.equal(updated.generation,old.generation+1);assert.equal(updated.revision,old.revision+1);assert.equal(updated.status,"ready");
    assert.notEqual(updated.ciphertext,old.ciphertext);assert.doesNotMatch(JSON.stringify(sqlite.prepare("SELECT * FROM twitch_managed_bot_operator_oauth").get()),/old_(access|refresh)|access_token_abc|refresh_token_abc/);
    assert.equal(await completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,t),"failed");
    assert.equal(calls.length,2);
    assert.equal((await readManagedOperatorState({...env,TWITCH_MANAGED_BOT_MAINTENANCE_READY:"enabled"},t)).maintenanceEnabled,true);
    assert.equal((await readManagedOperatorState(env,updated.nextValidationDueAt)).state,"validation_due");
  }
});
test("ready, refreshing, missing and changed-identity grants cannot be recovered via operator OAuth",async()=>{
  for(const status of ["ready","refreshing","missing"]){
    const {env,store,sqlite}=setup();if(status!=="missing")await failedGrant(env,store,status);
    assert.equal((await beginManagedOperatorOAuth(env,actor,now,"reauthorize")).code,"recovery_not_allowed");
    assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_bot_operator_oauth").get().n,0);
  }
  const {env,store}=setup();await failedGrant(env,store);
  const mismatch={...env,TWITCH_MANAGED_BOT_USER_ID:"9999"};
  assert.equal((await readManagedOperatorState(mismatch,now)).state,"configuration_mismatch");
  assert.equal((await beginManagedOperatorOAuth(mismatch,actor,now,"reauthorize")).code,"recovery_not_allowed");
});
test("a stale recovery attempt is consumed without provider request and never replaces an intervening generation",async()=>{
  const {env,store}=setup(),old=await failedGrant(env,store),t=now+1000;
  const started=await beginManagedOperatorOAuth(env,actor,t,"reauthorize");assert.equal(started.code,"authorization_required");
  const pending=new URL(started.authorizeUrl).searchParams;
  const replacement=await prepareReplacementManagedBotGrant(env,old,"other_access","other_refresh",validProvider,t);
  assert.equal(replacement.code,"prepared");assert.equal(await store.compareAndSwap(old.revision,replacement.row),true);
  const {calls,fetcher}=provider(pending);
  assert.equal(await completeManagedOperatorOAuth(env,actor,pending.get("state"),"testcode",fetcher,t),"failed");
  assert.equal(calls.length,0);assert.deepEqual({...await store.read()},replacement.row);
});
test("invalid recovery token leaves failed grant untouched, with no replay",async()=>{
  const {env,store}=setup(),old=await failedGrant(env,store),t=now+1000;
  const started=await beginManagedOperatorOAuth(env,actor,t,"reauthorize");assert.equal(started.code,"authorization_required");const p=new URL(started.authorizeUrl).searchParams;
  const {calls,fetcher}=provider(p,{validation:{user_id:"5678"}});
  assert.equal(await completeManagedOperatorOAuth(env,actor,p.get("state"),"testcode",fetcher,t),"failed");
  assert.deepEqual({...await store.read()},old);
  assert.equal(await completeManagedOperatorOAuth(env,actor,p.get("state"),"testcode",fetcher,t),"failed");assert.equal(calls.length,2);
});
test("an out-of-band same-revision row mutation cannot authenticate a frozen recovery attempt",async()=>{
  const {env,store,sqlite}=setup();await failedGrant(env,store);const t=now+1000;
  const started=await beginManagedOperatorOAuth(env,actor,t,"reauthorize");assert.equal(started.code,"authorization_required");
  sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='reauthorization_required' WHERE id=1");
  const p=new URL(started.authorizeUrl).searchParams,{calls,fetcher}=provider(p);
  assert.equal(await completeManagedOperatorOAuth(env,actor,p.get("state"),"testcode",fetcher,t),"failed");assert.equal(calls.length,0);
  assert.equal((await store.read()).status,"reauthorization_required");
});
test("an intervening exact grant replacement during token exchange is never overwritten",async()=>{
  const {env,store}=setup(),old=await failedGrant(env,store),t=now+1000;
  const started=await beginManagedOperatorOAuth(env,actor,t,"reauthorize");assert.equal(started.code,"authorization_required");
  const p=new URL(started.authorizeUrl).searchParams,{calls,fetcher}=provider(p);
  const replacement=await prepareReplacementManagedBotGrant(env,old,"other_access","other_refresh",validProvider,t);
  assert.equal(replacement.code,"prepared");
  const interleaved=async(url,init)=>{if(url.endsWith("/token"))assert.equal(await store.compareAndSwapExact(old,replacement.row),true);return fetcher(url,init);};
  assert.equal(await completeManagedOperatorOAuth(env,actor,p.get("state"),"testcode",interleaved,t),"failed");
  assert.deepEqual({...await store.read()},replacement.row);assert.equal(calls.length,2);
});

function profileProvider(params,grants,token='new_access',refresh='new_refresh',override={}){
 const calls=[];
 const fetcher=async(url,init)=>{
  calls.push([url,init.method]);assert.equal(init.redirect,'manual');assert.ok(init.signal);
  if(url.endsWith('/token')){
   assert.equal(init.method,'POST');assert.equal(init.body.get('grant_type'),'authorization_code');assert.equal(init.body.get('redirect_uri'),redirect);
   assert.equal(await hashTwitchOAuthState(init.body.get('code_verifier')),params.get('code_challenge'));
   return Response.json({access_token:token,refresh_token:refresh,token_type:'bearer'});
  }
  assert.equal(url,'https://id.twitch.tv/oauth2/validate');assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'OAuth '+token);
  return Response.json({client_id:'testclient',user_id:'1234567',login:'sanci_bot',scopes:grants,expires_in:7200,...override});
 };
 return {calls,fetcher};
}
async function profileSeed(f,profile='chat'){
 const {env,store}=f,provider=async()=>Response.json({client_id:'testclient',user_id:'1234567',login:'sanci_bot',scopes:profile==='chat'?scopes:enhancedScopes,expires_in:7200});
 const prepared=await prepareInitialManagedBotGrant(env,'old_access','old_refresh',provider,now,profile);
 assert.equal(prepared.code,'prepared');assert.equal(await store.compareAndSwap(null,prepared.row),true);
 return prepared.row;
}
const startMode=async(f,mode,t,grants)=>{
 const start=await beginManagedOperatorOAuth(f.env,actor,t,mode);assert.equal(start.code,'authorization_required');
 const u=new URL(start.authorizeUrl);assert.equal(u.origin,'https://id.twitch.tv');assert.equal(u.searchParams.get('scope'),grants.join(' '));assert.equal(u.searchParams.get('force_verify'),'true');return u.searchParams;
};
test('moderation is optional first consent; exact chat-only default cannot be silently elevated',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());
 const p=await startMode(f,'enable_moderation',now,enhancedScopes),provider=profileProvider(p,enhancedScopes);
 assert.equal(await completeManagedOperatorOAuth(f.env,actor,p.get('state'),'testcode',provider.fetcher,now),'configured');
 assert.deepEqual(await readManagedOperatorState(f.env,now),{configured:true,state:'ready',maintenanceEnabled:false,...profileState('moderation',true,false,true)});
 assert.equal((await f.store.read()).generation,1);assert.equal(provider.calls.length,2);
 const live=await verifyStoredManagedBotGrant(f.env,f.store,provider.fetcher,now);
 assert.equal(live.code,'verified');assert.deepEqual(live.verifiedGrant.botScopes,enhancedScopes);
 assert.equal((await beginManagedOperatorOAuth(f.env,actor,now+600001,'enable_moderation')).code,'profile_change_not_allowed');
 const g=setup();t.after(()=>g.sqlite.close());const ordinary=await startMode(g,'initial',now,scopes),unexpected=profileProvider(ordinary,enhancedScopes);
 assert.equal(await completeManagedOperatorOAuth(g.env,actor,ordinary.get('state'),'testcode',unexpected.fetcher,now),'failed');assert.equal(await g.store.read(),null);
});
test('ready upgrade and explicit downgrade seal the selected exact profile, roll epoch and invalidate prior proof',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());const old=await profileSeed(f);
 const prior=await verifyStoredManagedBotGrant(f.env,f.store,validProvider,now);assert.equal(prior.code,'verified');
 const p=await startMode(f,'enable_moderation',now+1000,enhancedScopes),provider=profileProvider(p,enhancedScopes);
 // Begin only reserves encrypted consent state, never changes the grant.
 assert.deepEqual({...await f.store.read()},old);
 assert.equal(await completeManagedOperatorOAuth(f.env,actor,p.get('state'),'testcode',provider.fetcher,now+1000),'configured');
 const upgraded=await f.store.read();assert.equal(upgraded.generation,2);assert.equal(upgraded.revision,2);assert.equal(upgraded.status,'ready');
 assert.equal(await prior.checkCurrent(),'changed');assert.equal((await readManagedOperatorState(f.env,now+1000)).grantProfile,'moderation');
 assert.doesNotMatch(JSON.stringify(upgraded),/new_access|new_refresh|moderator:manage/);
 const proof=await verifyStoredManagedBotGrant(f.env,f.store,provider.fetcher,now+1001);assert.equal(proof.code,'verified');
 const q=await startMode(f,'disable_moderation',now+602000,scopes),downgrade=profileProvider(q,scopes,'restricted_access','restricted_refresh');
 assert.equal(await completeManagedOperatorOAuth(f.env,actor,q.get('state'),'testcode',downgrade.fetcher,now+602000),'configured');
 const restricted=await f.store.read();assert.equal(restricted.generation,3);assert.equal(restricted.revision,3);assert.equal(await proof.checkCurrent(),'changed');
 assert.deepEqual(await readManagedOperatorState(f.env,now+602000),{configured:true,state:'ready',maintenanceEnabled:false,...profileState('chat',false,true,false)});
 const restored=await verifyStoredManagedBotGrant(f.env,f.store,downgrade.fetcher,now+602000);assert.equal(restored.code,'verified');assert.deepEqual(restored.verifiedGrant.botScopes,scopes);
});
test('failed upgrade/downgrade or stale ready attempt leaves original encrypted grant and cannot replay',async t=>{
 for(const [initial,mode,grants,actual,override] of [
  ['chat','enable_moderation',enhancedScopes,enhancedScopes.slice(0,-1),{}],
  ['chat','enable_moderation',enhancedScopes,[...enhancedScopes,'channel:manage:broadcast'],{}],
  ['chat','enable_moderation',enhancedScopes,enhancedScopes,{user_id:'999'}],
  ['moderation','disable_moderation',scopes,enhancedScopes,{}],
 ]){
  const f=setup();const old=await profileSeed(f,initial),p=await startMode(f,mode,now+1000,grants),provider=profileProvider(p,actual,'next_access','next_refresh',override);
  assert.equal(await completeManagedOperatorOAuth(f.env,actor,p.get('state'),'testcode',provider.fetcher,now+1000),'failed');assert.deepEqual({...await f.store.read()},old);
  assert.equal(await completeManagedOperatorOAuth(f.env,actor,p.get('state'),'testcode',provider.fetcher,now+1000),'failed');assert.equal(provider.calls.length,2);f.sqlite.close();
 }
 const f=setup();t.after(()=>f.sqlite.close());const old=await profileSeed(f),p=await startMode(f,'enable_moderation',now+1000,enhancedScopes);
 const claim={...old,revision:2,status:'refreshing'};assert.equal(await f.store.compareAndSwap(old.revision,claim),true);
 const provider=profileProvider(p,enhancedScopes);assert.equal(await completeManagedOperatorOAuth(f.env,actor,p.get('state'),'testcode',provider.fetcher,now+1000),'failed');assert.equal(provider.calls.length,0);
 assert.equal((await beginManagedOperatorOAuth(f.env,actor,now+601001,'enable_moderation')).code,'profile_change_not_allowed');
 assert.equal((await readManagedOperatorState(f.env,now+601001)).canEnableModeration,false);
});
test('frozen profile recovery requests identical scope set; never silently downgrades or broadens',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());const old=await profileSeed(f,'moderation');
 const claimed={...old,revision:2,status:'refreshing'};assert.equal(await f.store.compareAndSwap(1,claimed),true);
 const failed={...claimed,revision:3,status:'uncertain'};assert.equal(await f.store.compareAndSwap(2,failed),true);
 const p=await startMode(f,'reauthorize',now+1000,enhancedScopes),wrong=profileProvider(p,scopes);
 assert.equal(await completeManagedOperatorOAuth(f.env,actor,p.get('state'),'testcode',wrong.fetcher,now+1000),'failed');assert.deepEqual({...await f.store.read()},failed);
 const again=await startMode(f,'reauthorize',now+602000,enhancedScopes),right=profileProvider(again,enhancedScopes);
 assert.equal(await completeManagedOperatorOAuth(f.env,actor,again.get('state'),'testcode',right.fetcher,now+602000),'configured');
 assert.equal((await f.store.read()).generation,2);assert.equal((await readManagedOperatorState(f.env,now+602000)).grantProfile,'moderation');
});
test('scope profile is backwards compatible with legacy encrypted payload; unknown sealed profiles and excess live scope fail closed',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());const old=await profileSeed(f);
 const key=JSON.stringify(['managed-twitch-bot-operator/v1',base.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY,base.TWITCH_CLIENT_ID,base.TWITCH_MANAGED_BOT_USER_ID,1]);
 const payload={accessToken:'old_access',refreshToken:'old_refresh',verifiedAt:old.verifiedAt,expiresAt:old.expiresAt,nextValidationDueAt:old.nextValidationDueAt};
 const install=async p=>{const sealed=await encryptTwitchToken(key,JSON.stringify(p));f.sqlite.prepare('UPDATE twitch_managed_bot_operator_grant SET ciphertext=?,iv=?').run(sealed.ciphertext,sealed.iv);};
 await install(payload);assert.deepEqual(await inspectManagedBotGrantProfile(f.env,await f.store.read(),now),{profile:'chat',ready:true});
 const legacy=await verifyStoredManagedBotGrant(f.env,f.store,validProvider,now);assert.equal(legacy.code,'verified');assert.deepEqual(legacy.verifiedGrant.botScopes,scopes);
 const excess=await verifyStoredManagedBotGrant(f.env,f.store,async()=>Response.json({client_id:'testclient',user_id:'1234567',login:'sanci_bot',scopes:enhancedScopes,expires_in:7200}),now);assert.equal(excess.code,'credential_invalid');
 await install({...payload,profile:'anything'});assert.deepEqual(await inspectManagedBotGrantProfile(f.env,await f.store.read(),now),{profile:null,ready:false});
 assert.equal((await beginManagedOperatorOAuth(f.env,actor,now,'enable_moderation')).code,'profile_change_not_allowed');
 assert.equal((await readManagedOperatorState(f.env,now)).state,'configuration_mismatch');
});
test('periodic validation and scheduled 401 renewal preserve exact seven-scope profile; lost or broadened scopes fail closed',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());await profileSeed(f,'moderation');f.env.TWITCH_MANAGED_BOT_MAINTENANCE_READY='enabled';
 const due=now+3600000,validation={client_id:'testclient',user_id:'1234567',login:'sanci_bot',scopes:enhancedScopes,expires_in:7200},calls=[];
 const get=async(url,init)=>{calls.push(init.method);assert.equal(init.method,'GET');return Response.json(validation);};
 assert.equal((await maintainStoredManagedBotGrant(f.env,f.store,get,due)).code,'validated');
 const current=await f.store.read();assert.equal(current.generation,1);assert.equal(current.revision,2);
 assert.deepEqual(await inspectManagedBotGrantProfile(f.env,current,due),{profile:'moderation',ready:true});
 const refresh=async(url,init)=>{
  calls.push(init.method);
  if(init.method==='POST'){
   assert.equal(init.body.get('refresh_token'),'old_refresh');assert.equal((await f.store.read()).status,'refreshing');
   return Response.json({access_token:'rotated_access',refresh_token:'rotated_refresh',expires_in:7200,scope:enhancedScopes,token_type:'bearer'});
  }
  return init.headers.Authorization==='OAuth old_access'?new Response(null,{status:401}):Response.json(validation);
 };
 assert.equal((await maintainStoredManagedBotGrant(f.env,f.store,refresh,due+3600000)).code,'renewed');
 const rotated=await f.store.read();assert.equal(rotated.generation,1);assert.equal(rotated.revision,4);assert.deepEqual(calls,['GET','GET','POST','GET']);
 assert.deepEqual(await inspectManagedBotGrantProfile(f.env,rotated,due+3600000),{profile:'moderation',ready:true});
 assert.equal((await maintainStoredManagedBotGrant(f.env,f.store,async()=>Response.json({...validation,scopes}),due+7200000)).code,'reauthorization_required');
 assert.equal((await f.store.read()).status,'reauthorization_required');assert.equal((await readManagedOperatorState(f.env,due+7200000)).moderationGrantReady,false);
 const g=setup();t.after(()=>g.sqlite.close());await profileSeed(g);g.env.TWITCH_MANAGED_BOT_MAINTENANCE_READY='enabled';let count=0;
 const broadened=async(url,init)=>{count++;return init.method==='GET'?new Response(null,{status:401}):Response.json({access_token:'broadened_access',refresh_token:'broadened_refresh',expires_in:7200,scope:enhancedScopes,token_type:'bearer'});};
 assert.equal((await maintainStoredManagedBotGrant(g.env,g.store,broadened,due)).code,'provider_uncertain');assert.equal(count,2);assert.equal((await g.store.read()).status,'uncertain');
 assert.equal((await inspectManagedBotGrantProfile(g.env,await g.store.read(),due)).profile,'chat');
});
test('profile-changing candidate requires exact module-issued CAS, no generic revision or forged same-epoch completion',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());const old=await profileSeed(f),previous=await f.store.read();
 const prepared=await prepareReplacementManagedBotGrant(f.env,previous,'upgrade_access','upgrade_refresh',async()=>Response.json({client_id:'testclient',user_id:'1234567',login:'sanci_bot',scopes:enhancedScopes,expires_in:7200}),now+1000,'moderation');
 assert.equal(prepared.code,'prepared');assert.equal(await f.store.compareAndSwap(previous.revision,prepared.row),false);
 assert.equal(await f.store.compareAndSwapExact(previous,{...prepared.row}),false);
 assert.equal(await f.store.compareAndSwapExact({...previous},prepared.row),false);
 // A forged same-generation encrypted update may not masquerade as an hourly validation.
 assert.equal(await f.store.compareAndSwapExact(previous,{...prepared.row,generation:previous.generation}),false);
 assert.deepEqual({...await f.store.read()},old);assert.equal(await f.store.compareAndSwapExact(previous,prepared.row),true);
});
test('moderator profile POST is exact operator-only same-origin consent; browser cannot supply arbitrary scopes or identity',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());f.sqlite.exec(`CREATE TABLE users(id TEXT,email TEXT,display_name TEXT,role TEXT,is_active INTEGER); CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT); CREATE TABLE sites(id TEXT,status TEXT); INSERT INTO sites VALUES ('site-default','active')`);
 for(const id of [actor,'tenant']){
  f.sqlite.prepare('INSERT INTO users VALUES (?,?,?,?,1)').run(id,id+'@test.invalid',id,'admin');
  f.sqlite.prepare('INSERT INTO sessions VALUES (?,?,?)').run(id,await hashTwitchOAuthState(id+'-session'),'2099-01-01T00:00:00Z');
 }
 const post=(id,body,extra={})=>managedBotOperatorRoute(new Request(origin+MANAGED_OPERATOR_CONNECT,{method:'POST',headers:{Cookie:'sanci9517_session='+id+'-session',Origin:origin,'Content-Type':'application/json',...extra},body}),f.env,'site-default');
 const enable='{"confirm":true,"mode":"enable_moderation"}',disable='{"confirm":true,"mode":"disable_moderation"}';
 assert.equal((await post('tenant',enable)).status,404);assert.equal((await post(actor,enable,{Origin:'https://evil.test'})).status,403);
 assert.equal((await post(actor,enable,{'Sec-Fetch-Site':'cross-site'})).status,403);
 for(const body of ['{"confirm":false,"mode":"enable_moderation"}','{"confirm":true,"mode":"enable_moderation","scope":"channel:manage:broadcast"}','{"confirm":true,"mode":"enable_moderation","mode":"initial"}','{"confirm":true,"mode":"moderation"}'])assert.equal((await post(actor,body)).status,400);
 const wrong=await post(actor,disable);assert.equal(wrong.status,409);assert.equal((await wrong.json()).code,'profile_change_not_allowed');
 const started=await post(actor,enable);assert.equal(started.status,200);assert.equal(new URL((await started.json()).authorizeUrl).searchParams.get('scope'),enhancedScopes.join(' '));assert.equal(await f.store.read(),null);
});
test('scope upgrade callback cannot overwrite a concurrently claimed grant during token exchange',async t=>{
 const f=setup();t.after(()=>f.sqlite.close());const old=await profileSeed(f),p=await startMode(f,'enable_moderation',now+1000,enhancedScopes),provider=profileProvider(p,enhancedScopes);
 const claim={...old,revision:2,status:'refreshing'};
 const interleave=async(url,init)=>{
  if(init.method==='POST')assert.equal(await f.store.compareAndSwap(old.revision,claim),true);
  return provider.fetcher(url,init);
 };
 assert.equal(await completeManagedOperatorOAuth(f.env,actor,p.get('state'),'testcode',interleave,now+1000),'failed');
 assert.deepEqual({...await f.store.read()},claim);assert.equal(provider.calls.length,2);
});


test("operator can explicitly quarantine the exact expired legacy claim then reauthorize, never reuse or silently upgrade scopes",async()=>{
  const {env,store,sqlite}=setup(),claim=await failedGrant(env,store,"refreshing"),t=claim.expiresAt+20*60*1000;
  assert.equal((await readManagedOperatorState(env,t-1)).refreshQuarantineProof,undefined);
  const proof=(await readManagedOperatorState(env,t)).refreshQuarantineProof;assert.match(proof,/^[A-Za-z0-9_-]{43}$/);
  assert.equal((await quarantineManagedOperatorRefresh(env,"tenant",proof,t)).code,"unavailable");
  assert.equal((await quarantineManagedOperatorRefresh(env,actor,proof,t-1)).code,"recovery_not_allowed");
  assert.equal((await quarantineManagedOperatorRefresh(env,actor,"a".repeat(43),t)).code,"recovery_not_allowed");
  assert.deepEqual({...await store.read()},{...claim});
  assert.equal(sqlite.prepare("SELECT count(*) n FROM audit_log").get().n,0);
  const results=await Promise.all([quarantineManagedOperatorRefresh(env,actor,proof,t),quarantineManagedOperatorRefresh(env,actor,proof,t)]);
  assert.deepEqual(results.map(r=>r.code).sort(),["quarantined","recovery_not_allowed"]);
  const quarantined=await store.read();assert.equal(quarantined.status,"uncertain");assert.equal(quarantined.revision,claim.revision+1);assert.equal(quarantined.generation,claim.generation);assert.equal(quarantined.ciphertext,claim.ciphertext);
  assert.equal((await quarantineManagedOperatorRefresh(env,actor,proof,t)).code,"recovery_not_allowed");
  assert.equal((await readManagedOperatorState(env,t)).refreshQuarantineProof,undefined);
  const logs=sqlite.prepare("SELECT user_id,action,metadata_json FROM audit_log").all();assert.ok(logs.length>=1&&logs.length<=2);for(const log of logs){assert.equal(log.user_id,actor);assert.equal(log.action,"integration.twitch.managed_bot.refresh_quarantine_requested");assert.deepEqual(JSON.parse(log.metadata_json),{generation:claim.generation,revision:claim.revision,kind:"legacy"});}
  const result=await beginManagedOperatorOAuth(env,actor,t,"reauthorize");assert.equal(result.code,"authorization_required");const params=new URL(result.authorizeUrl).searchParams;assert.equal(params.get("scope"),scopes.join(" "));
  const {calls,fetcher}=provider(params);assert.equal(await completeManagedOperatorOAuth(env,actor,params.get("state"),"testcode",fetcher,t),"configured");assert.equal(calls.length,2);
  const recovered=await store.read();assert.equal(recovered.status,"ready");assert.equal(recovered.generation,claim.generation+1);assert.notEqual(recovered.ciphertext,quarantined.ciphertext);
});
test("legacy refresh quarantine route denies other tenants, wrong origin, stale proof, revoked membership and unaudited writes",async()=>{
  const {env,store,sqlite}=setup();env.SITE_MEMBERSHIP_ENFORCEMENT="enabled";
  const claim=await failedGrant(env,store,"refreshing",Date.now()-3*3600000);const realNow=Date.now();
  sqlite.exec("CREATE TABLE users(id TEXT,email TEXT,display_name TEXT,role TEXT,is_active INTEGER); CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT); CREATE TABLE sites(id TEXT,status TEXT); CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT); INSERT INTO sites VALUES ('site-default','active'),('site-other','active')");
  for(const id of [actor,"tenant"]){sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run(id,id+"@test.invalid",id,"admin");sqlite.prepare("INSERT INTO sessions VALUES (?,?,?)").run(id,await hashTwitchOAuthState(id+"-session"),"2099-01-01T00:00:00Z");sqlite.prepare("INSERT INTO site_memberships VALUES (?,?,?,?)").run(id,id===actor?"site-default":"site-other","admin","active");}
  const proof=(await readManagedOperatorState(env,realNow)).refreshQuarantineProof;
  const body=JSON.stringify({confirm:true,mode:"quarantine_refresh",proof});
  const route=(id=actor,site="site-default",headerOrigin=origin,payload=body)=>managedBotOperatorRoute(new Request(origin+MANAGED_OPERATOR_CONNECT,{method:"POST",headers:{Cookie:"sanci9517_session="+id+"-session",Origin:headerOrigin,"Content-Type":"application/json"},body:payload}),env,site);
  assert.equal((await route("tenant","site-other")).status,404);assert.equal((await route("tenant")).status,404);
  assert.equal((await route(actor,"site-default","https://evil.test")).status,403);
  assert.equal((await route(actor,"site-default",origin,JSON.stringify({confirm:false,mode:"quarantine_refresh",proof}))).status,400);
  sqlite.prepare("UPDATE site_memberships SET status='revoked' WHERE user_id=?").run(actor);
  assert.equal((await route()).status,404);sqlite.prepare("UPDATE site_memberships SET status='active' WHERE user_id=?").run(actor);
  sqlite.exec("ALTER TABLE audit_log RENAME TO audit_log_unavailable");assert.equal((await route()).status,503);assert.deepEqual({...await store.read()},{...claim});
  sqlite.exec("ALTER TABLE audit_log_unavailable RENAME TO audit_log");
  const first=await route();assert.equal(first.status,200);assert.deepEqual(await first.json(),{code:"quarantined"});
  assert.equal((await route()).status,409);assert.equal((await store.read()).status,"uncertain");
  assert.equal(sqlite.prepare("SELECT count(*) n FROM audit_log").get().n,1);
});

import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
async function sessionFixture(t){
 const f=setup();t.after(()=>f.sqlite.close());
 const otherOrigin='https://other.test',site='site-default',otherSite='site-other';
 f.sqlite.exec(`CREATE TABLE users(id TEXT,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
  CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
  CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
  INSERT INTO sites VALUES ('site-default','First','active'),('site-other','Other','active');
  CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
  INSERT INTO site_domains VALUES ('example.test','site-default','verified','2029-01-01'),('other.test','site-other','verified','2029-01-01');
  CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
  INSERT INTO site_memberships VALUES ('operator-123','site-default','admin','active'),('tenant','site-other','admin','active');
  INSERT INTO users VALUES ('operator-123','o@test.invalid','Operator','admin',1),('tenant','t@test.invalid','Tenant','admin',1);`);
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'example.test':site,'other.test':otherSite})});
 const first=generateTenantSessionToken(),alternate=generateTenantSessionToken(),other=generateTenantSessionToken();
 const hashes=new Map();
 for(const [token,id,host,target] of [[first,actor,origin,site],[alternate,actor,origin,site],[other,'tenant',otherOrigin,otherSite]]){
  const hash=await hashTenantSessionToken(token,target,new Request(host));hashes.set(token,hash);
  f.sqlite.prepare('INSERT INTO sessions VALUES (?,?,?)').run(id,hash,'2999-01-01T00:00:00Z');
 }
 const original=f.env.DB;
 const route=(token,path=MANAGED_OPERATOR_CONNECT,method='GET',host=origin,target=site,body='{"confirm":true}')=>managedBotOperatorRoute(new Request(host+path,{method,headers:{Cookie:'sanci9517_session='+token,Origin:host,'Content-Type':'application/json'},...(method==='POST'?{body}:{})}),f.env,target);
 const begin=token=>route(token,MANAGED_OPERATOR_CONNECT,'POST');
 const callback=(token,p,host=origin,target=site)=>route(token,MANAGED_OPERATOR_CALLBACK+'?state='+p.get('state')+'&code=testcode','GET',host,target);
 const attempt=()=>f.sqlite.prepare('SELECT consumed_at FROM twitch_managed_bot_operator_oauth').get();
 const logout=token=>f.sqlite.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashes.get(token));
 const login=token=>f.sqlite.prepare('INSERT INTO sessions VALUES (?,?,?)').run(actor,hashes.get(token),'2999-01-01T00:00:00Z');
 function race(match,method,effect,after=false){let hit=false;f.env.DB={prepare(sql){const stmt=original.prepare(sql);if(!match(sql))return stmt;const wrap=bound=>({...bound,[method]:async()=>{if(!after){effect();hit=true;}const result=await bound[method]();if(after){effect();hit=true;}return result;}});return {...wrap(stmt),bind(...args){return wrap(stmt.bind(...args));}};}};return ()=>{f.env.DB=original;assert.equal(hit,true,'injected race reached SQL boundary');};}
 return {...f,first,alternate,other,site,otherSite,otherOrigin,hashes,route,begin,callback,attempt,logout,login,race};
}

test('platform operator HTTP attempt binds exact host session, denies old unbound or copied callback and fences claim before any provider I/O',async t=>{
 const f=await sessionFixture(t);let clock=now;const realNow=Date.now,realFetch=globalThis.fetch;Date.now=()=>clock;t.after(()=>{Date.now=realNow;globalThis.fetch=realFetch;});
 let providerCalls=0;globalThis.fetch=async()=>{providerCalls++;throw Error('unexpected provider');};
 const old=await start(f.env);
 const denied=await f.callback(f.first,old);assert.equal(denied.status,303);assert.match(denied.headers.get('Location'),/managed_operator=failed$/);assert.equal(f.attempt().consumed_at,null);assert.equal(providerCalls,0);
 clock+=600001;
 const endReserve=f.race(sql=>sql.startsWith('INSERT INTO twitch_managed_bot_operator_oauth'),'run',()=>f.logout(f.first));
 let r=await f.begin(f.first);endReserve();assert.equal(r.status,404);assert.equal(await r.text(),'');assert.equal(f.attempt().consumed_at,null);
 f.login(f.first);r=await f.begin(f.first);assert.equal(r.status,200,await r.clone().text());const p=new URL((await r.json()).authorizeUrl).searchParams;
 assert.equal((await f.callback(f.other,p, f.otherOrigin,f.otherSite)).status,404);
 assert.equal((await f.callback(f.other,p)).status,404);
 r=await f.callback(f.alternate,p);assert.equal(r.status,303);assert.match(r.headers.get('Location'),/managed_operator=failed$/);assert.equal(f.attempt().consumed_at,null);assert.equal(providerCalls,0);
 const endClaim=f.race(sql=>sql.startsWith('UPDATE twitch_managed_bot_operator_oauth SET consumed_at='),'first',()=>f.logout(f.first));
 r=await f.callback(f.first,p);endClaim();assert.equal(r.status,404);assert.equal(f.attempt().consumed_at,null);assert.equal(providerCalls,0);
 f.login(f.first);const {calls,fetcher}=provider(p);globalThis.fetch=fetcher;
 r=await f.callback(f.first,p);assert.equal(r.status,303);assert.match(r.headers.get('Location'),/managed_operator=configured$/);assert.equal(calls.length,2);assert.ok(f.attempt().consumed_at!==null);assert.equal((await f.store.read()).status,'ready');
 assert.equal((await f.route(f.other,MANAGED_OPERATOR_CONNECT,'GET',f.otherOrigin,f.otherSite)).status,404);
 // Revoke the local role after reading the private shared grant status.
 const endRead=f.race(sql=>sql.startsWith('SELECT generation,revision,status,client_id AS clientId'),'first',()=>f.sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default'"),true);
 r=await f.route(f.first);endRead();assert.equal(r.status,404);assert.equal(await r.text(),'');
 f.sqlite.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default'");assert.equal((await f.route(f.alternate)).status,200);
});

test('operator initial grant and quarantine CAS fence session loss, while validation in progress and at exact database write',async t=>{
 const f=await sessionFixture(t);let clock=now;const realNow=Date.now,realFetch=globalThis.fetch;Date.now=()=>clock;t.after(()=>{Date.now=realNow;globalThis.fetch=realFetch;});
 let r=await f.begin(f.first);assert.equal(r.status,200);let p=new URL((await r.json()).authorizeUrl).searchParams;
 let v=provider(p);globalThis.fetch=async(url,init)=>{const response=await v.fetcher(url,init);if(init.method==='GET')f.logout(f.first);return response;};
 r=await f.callback(f.first,p);assert.equal(r.status,404);assert.equal(v.calls.length,2);assert.equal(await f.store.read(),null);assert.ok(f.attempt().consumed_at!==null);
 f.login(f.first);clock+=600001;r=await f.begin(f.first);assert.equal(r.status,200);p=new URL((await r.json()).authorizeUrl).searchParams;
 v=provider(p);globalThis.fetch=v.fetcher;
 const endCommit=f.race(sql=>sql.startsWith('INSERT INTO twitch_managed_bot_operator_grant('),'run',()=>f.sqlite.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default'"));
 r=await f.callback(f.first,p);endCommit();assert.equal(r.status,404);assert.equal(v.calls.length,2);assert.equal(await f.store.read(),null);
 f.sqlite.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-default'");assert.equal((await f.route(f.alternate)).status,200);
 // An already-authorized audit intent cannot authorize a quarantine CAS
 // after the exact initiating browser logs out.
 const claim=await failedGrant(f.env,f.store,'refreshing',clock-3*3600000);
 const proof=(await readManagedOperatorState(f.env,clock)).refreshQuarantineProof;
 const body=JSON.stringify({confirm:true,mode:'quarantine_refresh',proof});
 const endQuarantine=f.race(sql=>sql.startsWith('UPDATE twitch_managed_bot_operator_grant SET generation='),'run',()=>f.logout(f.first));
 r=await f.route(f.first,MANAGED_OPERATOR_CONNECT,'POST',origin,f.site,body);endQuarantine();assert.equal(r.status,404);assert.deepEqual({...await f.store.read()},{...claim});
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM audit_log').get().n,1);
 assert.equal((await f.route(f.alternate,MANAGED_OPERATOR_CONNECT,'POST',origin,f.site,body)).status,200);assert.equal((await f.store.read()).status,'uncertain');
});

test("platform operator OAuth cannot reserve, consume or persist after verified canonical-domain revocation",async t=>{
 const f=await sessionFixture(t);let clock=now;const realNow=Date.now,realFetch=globalThis.fetch;Date.now=()=>clock;t.after(()=>{Date.now=realNow;globalThis.fetch=realFetch;});
 const revoke=()=>f.sqlite.exec("UPDATE site_domains SET status='revoked' WHERE hostname='example.test'");
 const restore=()=>f.sqlite.exec("UPDATE site_domains SET status='verified' WHERE hostname='example.test'");
 let calls=0;globalThis.fetch=async()=>{calls++;throw Error("unexpected provider");};
 let end=f.race(sql=>sql.startsWith("INSERT INTO twitch_managed_bot_operator_oauth"),"run",revoke);
 let r=await f.begin(f.first);end();assert.equal(r.status,404);assert.equal(f.attempt(),undefined);assert.equal(calls,0);restore();
 r=await f.begin(f.first);assert.equal(r.status,200);let p=new URL((await r.json()).authorizeUrl).searchParams;
 end=f.race(sql=>sql.startsWith("UPDATE twitch_managed_bot_operator_oauth SET consumed_at="),"first",revoke);
 r=await f.callback(f.first,p);end();assert.equal(r.status,404);assert.equal(f.attempt().consumed_at,null);assert.equal(calls,0);restore();
 const v=provider(p);globalThis.fetch=v.fetcher;
 end=f.race(sql=>sql.startsWith("INSERT INTO twitch_managed_bot_operator_grant("),"run",revoke);
 r=await f.callback(f.first,p);end();assert.equal(r.status,404);assert.equal(v.calls.length,2);
 assert.equal(await f.store.read(),null);assert.ok(f.attempt().consumed_at!==null);restore();
 assert.equal((await f.route(f.other,MANAGED_OPERATOR_CONNECT,"GET",f.otherOrigin,f.otherSite)).status,404);
 assert.equal((await f.route(f.alternate)).status,200);
});
