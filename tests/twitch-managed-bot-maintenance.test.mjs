import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createManagedBotOperatorGrantStore} from "../src/core/twitch-managed-bot-operator-store.ts";
import {prepareInitialManagedBotGrant,renewManagedBotGrantAfter401,maintainStoredManagedBotGrant,inspectStoredManagedBotGrant,verifyStoredManagedBotGrant,MANAGED_REFRESH_QUARANTINE_MS} from "../src/core/twitch-managed-bot-renewal.ts";
const migration=readFileSync(new URL("../scripts/pending/0055_twitch_managed_bot_operator_grant.sql",import.meta.url),"utf8");
const legacySchema=readFileSync(new URL("../tests/fixtures/managed-operator-legacy-trigger-observed.sql",import.meta.url),"utf8");
const repairSchema=readFileSync(new URL("../scripts/pending/0069_twitch_managed_operator_same_epoch_refresh.sql",import.meta.url),"utf8");
const env={TWITCH_CLIENT_ID:"testclient",TWITCH_CLIENT_SECRET:"test_secret",TWITCH_MANAGED_BOT_USER_ID:"1234567",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"test_operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_MAINTENANCE_READY:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1"};
const now=Date.parse("2030-01-01T00:00:00Z");
const due=now+3600000,early=due-300000;
const scopes=["user:read:chat","user:write:chat","user:bot"];
const validation={client_id:"testclient",user_id:"1234567",login:"sanci_bot",scopes,expires_in:7200};
const refresh={access_token:"new_access",refresh_token:"new_refresh",expires_in:3600,scope:scopes,token_type:"bearer"};
function provider(onGet=()=>Response.json(validation),onPost=()=>Response.json(refresh)){
  const calls=[];
  const fetcher=async(url,init)=>{
    assert.equal(url,init.method==="POST"?"https://id.twitch.tv/oauth2/token":"https://id.twitch.tv/oauth2/validate");assert.equal(init.redirect,"manual");assert.ok(init.signal);
    calls.push({method:init.method,auth:init.headers.Authorization,body:init.body?.toString()});
    return init.method==="POST"?onPost():onGet(init.headers.Authorization);
  };
  return {fetcher,calls};
}
async function setup(schema="repaired"){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(migration);
  if(schema!=="fresh")sqlite.exec(legacySchema);
  if(schema!=="legacy")sqlite.exec(repairSchema);
  const db={prepare(sql){
    const statement=sqlite.prepare(sql);
    const query=args=>({first:async()=>statement.get(...args)??null,run:async()=>({success:true,meta:{changes:Number(statement.run(...args).changes)}})});
    return {...query([]),bind:(...args)=>query(args)};
  }};
  const store=createManagedBotOperatorGrantStore(db);
  const initial=await prepareInitialManagedBotGrant(env,"old_access","old_refresh",provider().fetcher,now);
  assert.equal(initial.code,"prepared");assert.equal(await store.compareAndSwap(null,initial.row),true);
  return {sqlite,store,initial:initial.row};
}
test("explicit three-way opt-in and valid clock gate zero store/provider calls",async()=>{
  const forbidden={async read(){throw Error("unexpected read");},async compareAndSwap(){throw Error("unexpected write");},async compareAndSwapExact(){throw Error("unexpected write");}};
  const p=provider();
  for(const key of ["TWITCH_MANAGED_BOT_MAINTENANCE_READY","TWITCH_MANAGED_BOT_SCHEMA_READY","TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE"]){
    assert.equal((await maintainStoredManagedBotGrant({...env,[key]:undefined},forbidden,p.fetcher,due)).code,"disabled");
  }
  assert.equal((await maintainStoredManagedBotGrant(env,forbidden,p.fetcher,NaN)).code,"configuration_invalid");
  assert.deepEqual(p.calls,[]);
});
test("due validation re-encrypts fresh metadata only, same generation and token pair",async()=>{
  const {store,initial}=await setup();const p=provider();
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,early-1)).code,"not_due");
  assert.deepEqual(p.calls,[]);
  const r=await maintainStoredManagedBotGrant(env,store,p.fetcher,early);
  assert.equal(r.code,"validated");assert.equal(r.active,false);assert.equal(r.generation,1);
  assert.deepEqual(p.calls.map(c=>[c.method,c.auth]),[["GET","OAuth old_access"]]);
  const row=await store.read();
  assert.equal(row.generation,1);assert.equal(row.revision,2);assert.equal(row.status,"ready");
  assert.equal(row.verifiedAt,early);assert.equal(row.nextValidationDueAt,early+3600000);assert.notEqual(row.ciphertext,initial.ciphertext);
  assert.equal((await inspectStoredManagedBotGrant(env,store,due)).code,"verification_required");
  assert.equal((await verifyStoredManagedBotGrant(env,store,p.fetcher,due)).code,"verified");
  assert.equal(p.calls[1].auth,"OAuth old_access");
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due)).code,"not_due");
  assert.deepEqual(p.calls.map(c=>c.method),["GET","GET"]);
  const q=provider(auth=>auth==="OAuth old_access"?new Response("401",{status:401}):Response.json(validation));
  assert.equal((await maintainStoredManagedBotGrant(env,store,q.fetcher,early+3600000)).code,"renewed");
  assert.equal(new URLSearchParams(q.calls[1].body).get("refresh_token"),"old_refresh");
});
test("scheduled 401 refresh preserves authorization generation with new revision and exact scope string",async()=>{
  const {store}=await setup();
  const p=provider(auth=>auth==="OAuth old_access"?new Response("unauthorized",{status:401}):Response.json(validation),()=>Response.json({...refresh,scope:scopes.join(" ")}));
  const result=await maintainStoredManagedBotGrant(env,store,p.fetcher,due);
  assert.equal(result.code,"renewed");assert.equal(result.generation,1);
  assert.deepEqual(p.calls.map(c=>c.method),["GET","POST","GET"]);
  const r=await store.read();assert.equal(r.generation,1);assert.equal(r.revision,3);assert.equal(r.status,"ready");
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+1000)).code,"not_due");
  assert.equal(p.calls.length,3);
  assert.doesNotMatch(JSON.stringify(r),/new_access|new_refresh|old_access/);
});
test("403, identity mismatch, missing or excessive scopes fail closed without refresh; terminal state stays blocked",async()=>{
  for(const response of [()=>new Response("forbidden",{status:403}),()=>Response.json({...validation,user_id:"777"}),()=>Response.json({...validation,scopes:["user:bot"]}),()=>Response.json({...validation,scopes:[...scopes,"channel:manage:broadcast"]})]){
    const {store}=await setup();const p=provider(response);
    assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,early)).code,"reauthorization_required");
    const row=await store.read();assert.equal(row.status,"reauthorization_required");assert.equal(row.revision,2);assert.equal(row.generation,1);
    assert.equal((await inspectStoredManagedBotGrant(env,store,early)).code,"operator_recovery_required");
    assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due)).code,"operator_recovery_required");
    assert.deepEqual(p.calls.map(c=>c.method),["GET"]);
  }
});
test("429, malformed response/network and 5xx never refresh or advance durable deadline",async()=>{
  for(const [response,code] of [[()=>new Response("rate limit",{status:429}),"provider_rate_limited"],[()=>new Response("bad",{status:503}),"provider_unavailable"],[()=>new Response("{"),"provider_unavailable"],[()=>{throw Error("network old_access");},"provider_unavailable"]]){
    const {store,initial}=await setup();const p=provider(response);
    const r=await maintainStoredManagedBotGrant(env,store,p.fetcher,early);
    assert.equal(r.code,code);assert.deepEqual({...await store.read()},initial);assert.deepEqual(p.calls.map(c=>c.method),["GET"]);
    assert.equal((await inspectStoredManagedBotGrant(env,store,due)).code,"validation_due");assert.doesNotMatch(JSON.stringify(r),/old_access/);
  }
});
test("near expiry discovered early shortens deadline without proactive refresh or reauthorization",async()=>{
  const {store,initial}=await setup();const p=provider(()=>Response.json({...validation,expires_in:45}));
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,early)).code,"validation_due");
  const row=await store.read();assert.equal(row.status,"ready");assert.equal(row.generation,1);assert.equal(row.revision,2);
  assert.equal(row.verifiedAt,initial.verifiedAt);assert.equal(row.nextValidationDueAt,early);
  assert.equal((await inspectStoredManagedBotGrant(env,store,early)).code,"validation_due");
  assert.deepEqual(p.calls.map(c=>c.method),["GET"]);
  const q=provider(auth=>auth==="OAuth old_access"?new Response("expired",{status:401}):Response.json(validation));
  assert.equal((await maintainStoredManagedBotGrant(env,store,q.fetcher,due)).code,"renewed");
});
test("two simultaneous 401 checks can only submit one refresh POST and never reclaim lock",async()=>{
  const {store}=await setup();let release;const gate=new Promise(resolve=>{release=resolve;});let entered;const started=new Promise(resolve=>{entered=resolve;});
  const p=provider(auth=>auth==="OAuth old_access"?new Response("expired",{status:401}):Response.json(validation),async()=>{entered();await gate;return Response.json(refresh);});
  const first=maintainStoredManagedBotGrant(env,store,p.fetcher,due);
  await started;
  assert.equal((await store.read()).status,"refreshing");
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+MANAGED_REFRESH_QUARANTINE_MS-1)).code,"operator_recovery_required");
  release();assert.equal((await first).code,"renewed");assert.equal(p.calls.filter(c=>c.method==="POST").length,1);
});
test("401 racing a successful same-generation validation cannot refresh stale row",async()=>{
  const {store}=await setup();let release;const gate=new Promise(resolve=>{release=resolve;});let entered;const started=new Promise(resolve=>{entered=resolve;});
  const old=provider(async()=>{entered();await gate;return new Response("401",{status:401});});
  const operation=maintainStoredManagedBotGrant(env,store,old.fetcher,due);
  await started;
  const fresh=provider();assert.equal((await maintainStoredManagedBotGrant(env,store,fresh.fetcher,due+1)).code,"validated");
  release();assert.equal((await operation).code,"storage_conflict");assert.deepEqual(old.calls.map(c=>c.method),["GET"]);
  assert.equal((await store.read()).revision,2);assert.equal((await store.read()).generation,1);
});
test("full-row CAS defeats same-revision mutation during validation, and uncertain POST never retried",async()=>{
  const a=await setup();const p=provider(()=>{a.sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET ciphertext='changed'");return Response.json(validation);});
  assert.equal((await maintainStoredManagedBotGrant(env,a.store,p.fetcher,due)).code,"storage_conflict");
  assert.equal((await a.store.read()).ciphertext,"changed");
  const b=await setup(),q=provider(()=>new Response("401",{status:401}),()=>{throw Error("ambiguous response");});
  assert.equal((await maintainStoredManagedBotGrant(env,b.store,q.fetcher,due)).code,"provider_uncertain");
  assert.equal((await b.store.read()).status,"uncertain");
  assert.equal((await maintainStoredManagedBotGrant(env,b.store,q.fetcher,due+86400000)).code,"operator_recovery_required");
  assert.deepEqual(q.calls.map(c=>c.method),["GET","POST"]);
});
test("refresh scope format remains exact and does not accept a single missing or excessive scope string",async()=>{
  for(const scope of ["user:bot",scopes.join(" ")+" channel:manage:broadcast",scopes.join("  ")]){
    const {store}=await setup(),p=provider(()=>new Response("401",{status:401}),()=>Response.json({...refresh,scope}));
    assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due)).code,"provider_uncertain");
    assert.equal((await store.read()).status,"uncertain");assert.deepEqual(p.calls.map(c=>c.method),["GET","POST"]);
  }
});

test("scheduled refresh retains epoch but invalidates exact old proof, bars forged rollback and uses the new refresh pair",async()=>{
  const {store}=await setup();
  const old=await verifyStoredManagedBotGrant(env,store,provider().fetcher,early-10);
  assert.equal(old.code,"verified");
  let claimed;
  const p=provider(auth=>auth==="OAuth old_access"?new Response("401",{status:401}):Response.json(validation),async()=>{
    claimed=await store.read();
    assert.equal(claimed.status,"refreshing");
    assert.equal(await old.checkCurrent(),"changed");
    assert.equal((await inspectStoredManagedBotGrant(env,store,early)).code,"operator_recovery_required");
    // Even an otherwise well-shaped fake completion must not undo the fence.
    assert.equal(await store.compareAndSwapExact(claimed,{...claimed,revision:claimed.revision+1,status:"ready",verifiedAt:early,expiresAt:early+7200000,nextValidationDueAt:early+3600000,ciphertext:"forged"}),false);
    return Response.json(refresh);
  });
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,early)).code,"renewed");
  const current=await store.read();assert.equal(current.generation,1);assert.equal(current.revision,3);
  assert.equal(await old.checkCurrent(),"changed");
  assert.equal(await store.compareAndSwapExact(claimed,current),false);
  const second=provider(auth=>auth==="OAuth new_access"?new Response("401",{status:401}):Response.json(validation),()=>Response.json({...refresh,access_token:"newer_access",refresh_token:"newer_refresh"}));
  assert.equal((await maintainStoredManagedBotGrant(env,store,second.fetcher,current.nextValidationDueAt)).code,"renewed");
  assert.equal(new URLSearchParams(second.calls[1].body).get("refresh_token"),"new_refresh");
  assert.equal((await store.read()).generation,1);assert.equal((await store.read()).revision,5);
});

test("scheduled exchange with mismatched live refreshed identity or invalid refresh never preserves ready authorization",async()=>{
  for(const [post,after,code,status] of [
    [()=>Response.json(refresh),()=>Response.json({...validation,user_id:"777"}),"provider_uncertain","uncertain"],
    [()=>new Response("revoked",{status:401}),()=>Response.json(validation),"reauthorization_required","reauthorization_required"]
  ]){
    const {store}=await setup();
    const p=provider(auth=>auth==="OAuth old_access"?new Response("401",{status:401}):after(),post);
    assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due)).code,code);
    const current=await store.read();assert.equal(current.generation,1);assert.equal(current.status,status);
    assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+60000)).code,"operator_recovery_required");
  }
});


test("aged stamped refresh is quarantined, late completion cannot reactivate it, and old token is never retried",async()=>{
  const {store}=await setup();let release,entered;const gate=new Promise(resolve=>{release=resolve;}),started=new Promise(resolve=>{entered=resolve;});
  const p=provider(auth=>auth==="OAuth old_access"?new Response("expired",{status:401}):Response.json(validation),async()=>{entered();await gate;return Response.json(refresh);});
  const first=maintainStoredManagedBotGrant(env,store,p.fetcher,due);
  await started;const claim=await store.read();assert.equal(claim.status,"refreshing");assert.equal(claim.revision,2);
  // In-progress claim is untouched, even by concurrent maintenance.
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+MANAGED_REFRESH_QUARANTINE_MS-1)).code,"operator_recovery_required");
  assert.deepEqual({...await store.read()},{...claim});
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+MANAGED_REFRESH_QUARANTINE_MS)).code,"operator_recovery_required");
  const quarantined=await store.read();assert.equal(quarantined.status,"uncertain");assert.equal(quarantined.revision,claim.revision+1);assert.equal(quarantined.generation,claim.generation);
  assert.equal(quarantined.ciphertext,claim.ciphertext);
  release();assert.equal((await first).code,"storage_uncertain");
  assert.deepEqual({...await store.read()},{...quarantined});
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+86400000)).code,"operator_recovery_required");
  assert.equal(p.calls.filter(c=>c.method==="POST").length,1);
});
test("legacy refreshing row is not automatically abandoned merely because the access token expired",async()=>{
  const {store,initial}=await setup(),claim={...initial,status:"refreshing",revision:2};
  assert.equal(await store.compareAndSwapExact(await store.read(),claim),true);
  const p=provider();
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,now+86400000)).code,"operator_recovery_required");
  assert.deepEqual({...await store.read()},{...claim});assert.deepEqual(p.calls,[]);
});

test("observed legacy production guard reproduces failed renewal and quarantine; never retries rotated token",async()=>{
  const {sqlite,store}=await setup("legacy");
  const p=provider(auth=>auth==="OAuth old_access"?new Response("expired",{status:401}):Response.json(validation));
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due)).code,"storage_uncertain");
  assert.deepEqual(p.calls.map(c=>c.method),["GET","POST","GET"]);
  const claimed=await store.read();assert.equal(claimed.status,"refreshing");
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+MANAGED_REFRESH_QUARANTINE_MS)).code,"operator_recovery_required");
  assert.equal((await store.read()).status,"uncertain");
  const before=await store.read();sqlite.exec(repairSchema);sqlite.exec(repairSchema);
  assert.deepEqual(await store.read(),before);
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,due+86400000)).code,"operator_recovery_required");
  assert.equal(p.calls.filter(c=>c.method==="POST").length,1);
  sqlite.close();
});

test("repaired database preserves existing grant/history and blocks invalid same-epoch resurrection and rollback",async()=>{
  const {sqlite,store}=await setup("legacy");
  // Produce history via the actual legacy trusted refresh path and guard.
  assert.equal((await renewManagedBotGrantAfter401(env,store,1,provider().fetcher,now+1000)).code,"renewed");
  const original=await store.read();
  assert.equal(original.generation,2);
  const oldHistory=sqlite.prepare("SELECT * FROM twitch_managed_operator_refresh_continuity").all();
  sqlite.exec(repairSchema);sqlite.exec(repairSchema);
  assert.deepEqual(await store.read(),original);
  assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_operator_refresh_continuity").all(),oldHistory);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM sqlite_master WHERE name='twitch_managed_operator_refresh_continuity_transition'").get().n,0);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM sqlite_master WHERE name='twitch_managed_operator_refresh_continuity_transition_v2'").get().n,1);
  const p=provider(auth=>auth==="OAuth new_access"?new Response("401",{status:401}):Response.json(validation),()=>Response.json({...refresh,access_token:"newer_access",refresh_token:"newer_refresh"}));
  assert.equal((await maintainStoredManagedBotGrant(env,store,p.fetcher,original.nextValidationDueAt)).code,"renewed");
  assert.equal((await store.read()).generation,original.generation);
  assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_operator_refresh_continuity").all(),oldHistory);
  const change=(sql)=>assert.throws(()=>sqlite.exec(sql),/invalid_managed_operator|immutable_managed_operator/);
  sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='uncertain'");
  change("UPDATE twitch_managed_bot_operator_grant SET status='ready',revision=revision+1,verified_at=verified_at+1000,expires_at=expires_at+1000,next_validation_due_at=next_validation_due_at+1000,ciphertext='fake'");
  change("UPDATE twitch_managed_bot_operator_grant SET generation=1,revision=revision+1,status='ready'");
  change("UPDATE twitch_managed_operator_refresh_continuity SET start_generation=1");
  change("DELETE FROM twitch_managed_operator_refresh_continuity");
  change("INSERT INTO twitch_managed_operator_refresh_continuity VALUES(3,2,1,6,7,'testclient','1234567',9999999999999)");
  change("DELETE FROM twitch_managed_bot_operator_grant");
  sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='refreshing'");
  for(const sql of [
    "UPDATE twitch_managed_bot_operator_grant SET status='ready'",
    "UPDATE twitch_managed_bot_operator_grant SET status='ready',revision=revision+1,client_id='other',verified_at=verified_at+1000,expires_at=expires_at+1000,next_validation_due_at=next_validation_due_at+1000,ciphertext='fake'",
    "UPDATE twitch_managed_bot_operator_grant SET status='ready',revision=revision+1,verified_at=verified_at+1000,expires_at=expires_at+1000,next_validation_due_at=next_validation_due_at+1000"
  ]) change(sql);
  assert.equal((await store.read()).status,"refreshing");
  assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_operator_refresh_continuity").all(),oldHistory);
  sqlite.close();
});

test("fresh repair schema also preserves legacy generation-advancing transition contract",async()=>{
  const {sqlite,store}=await setup("fresh");
  const original=await store.read();
  sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='refreshing',revision=revision+1");
  sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='ready',generation=generation+1,revision=revision+1,verified_at=verified_at+1000,expires_at=expires_at+1000,next_validation_due_at=next_validation_due_at+1000,ciphertext='replacement'");
  const updated=await store.read();
  assert.equal(updated.generation,original.generation+1);
  const history=sqlite.prepare("SELECT current_generation,previous_generation,start_generation,locked_revision,completed_revision FROM twitch_managed_operator_refresh_continuity").get();
  assert.deepEqual({...history},{current_generation:2,previous_generation:1,start_generation:1,locked_revision:2,completed_revision:3});
  sqlite.close();
});
