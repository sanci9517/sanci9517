import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createManagedBotOperatorGrantStore } from "../src/core/twitch-managed-bot-operator-store.ts";
import { beginManagedOperatorOAuth,completeManagedOperatorOAuth,operatorOAuthConfig,readManagedOperatorState,MANAGED_OPERATOR_CALLBACK,MANAGED_OPERATOR_CONNECT } from "../src/core/twitch-managed-bot-operator-oauth.ts";
import { managedBotOperatorRoute } from "../src/routes/admin/managed-bot-operator.ts";
import { prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant } from "../src/core/twitch-managed-bot-renewal.ts";
import { hashTwitchOAuthState } from "../src/core/twitch-crypto.ts";
const actor="operator-123",origin="https://example.test",redirect=origin+MANAGED_OPERATOR_CALLBACK,now=Date.parse("2030-01-01T00:00:00Z");
const base={TWITCH_CLIENT_ID:"testclient",TWITCH_CLIENT_SECRET:"test_secret",TWITCH_MANAGED_BOT_USER_ID:"1234567",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"test_operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_OPERATOR_USER_ID:actor,TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI:redirect,TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY:"enabled"};
const scopes=["user:read:chat","user:write:chat","user:bot"];
function setup(){
  const sqlite=new DatabaseSync(":memory:");
  for(const name of ["0055_twitch_managed_bot_operator_grant.sql","0056_twitch_managed_bot_operator_oauth.sql"]){
    const migration=readFileSync(new URL("../scripts/pending/"+name,import.meta.url),"utf8");sqlite.exec(migration);sqlite.exec(migration);
  }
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
  sqlite.exec("CREATE TABLE users(id TEXT,email TEXT,display_name TEXT,role TEXT,is_active INTEGER); CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT)");
  for(const [id,role] of [[actor,"admin"],["tenant","admin"],["editor","editor"]]){
    sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run(id,id+"@test.invalid",id,role);
    sqlite.prepare("INSERT INTO sessions VALUES (?,?,?)").run(id,await hashTwitchOAuthState(id+"-session"),"2099-01-01T00:00:00Z");
  }
  const route=(id,method="GET",body,extra={})=>managedBotOperatorRoute(new Request(origin+MANAGED_OPERATOR_CONNECT,{method,headers:{Cookie:"sanci9517_session="+id+"-session",Origin:origin,"Content-Type":"application/json",...extra},...(body===undefined?{}:{body})}),env,"site-default");
  assert.equal((await route("tenant")).status,404);assert.equal((await route("editor")).status,404);
  assert.deepEqual(await (await route(actor)).json(),{configured:false,state:"missing",maintenanceEnabled:false});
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
async function failedGrant(env,store,status="uncertain"){
  const prepared=await prepareInitialManagedBotGrant(env,"old_access","old_refresh",validProvider,now);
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
    assert.deepEqual(await readManagedOperatorState(env,t),{configured:true,state:status,maintenanceEnabled:false});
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
