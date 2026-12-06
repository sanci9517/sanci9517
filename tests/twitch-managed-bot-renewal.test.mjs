import test from "node:test";
import assert from "node:assert/strict";
import {prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant,renewManagedBotGrantAfter401} from "../src/core/twitch-managed-bot-renewal.ts";
const now=Date.parse("2030-01-01T00:00:00Z");
const env={TWITCH_CLIENT_ID:"testclient",TWITCH_CLIENT_SECRET:"test_client_secret",TWITCH_MANAGED_BOT_USER_ID:"1234567",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"test_operator_separate_encryption_key_1234"};
const scopes=["user:read:chat","user:write:chat","user:bot"];
const validation={client_id:"testclient",user_id:"1234567",login:"sanci_bot",scopes,expires_in:7200};
const refresh={access_token:"new_access",refresh_token:"new+refresh/token?",token_type:"bearer",expires_in:3600,scope:scopes};
function provider(onPost=()=>Response.json(refresh),onGet=()=>Response.json(validation)){
  const calls=[];
  const fetcher=async(url,options)=>{
    calls.push({url,method:options.method,authorization:options.headers.Authorization,body:options.body?.toString(),redirect:options.redirect});
    assert.ok(options.signal);assert.equal(options.redirect,"manual");
    assert.equal(url,options.method==="POST"?"https://id.twitch.tv/oauth2/token":"https://id.twitch.tv/oauth2/validate");
    return options.method==="POST"?onPost():onGet();
  };
  return {calls,fetcher};
}
async function seed(){
  const p=provider(), initial=await prepareInitialManagedBotGrant(env,"old_access","old+refresh/token?",p.fetcher,now);
  assert.equal(initial.code,"prepared");assert.equal(p.calls.length,1);assert.equal(p.calls[0].method,"GET");
  const history=[];
  let row=initial.row;
  const store={read:async()=>row,compareAndSwap:async(rev,next)=>{if(row?.revision!==rev)return false;row=next;history.push(next);return true;}};
  return {store,initial:initial.row,history,current:()=>row,set:value=>{row=value;}};
}
test("initial grant independently verifies and encrypts pair, not stored or exposed",async()=>{
  const {initial}=await seed();
  assert.equal(initial.status,"ready");assert.equal(initial.generation,1);assert.equal(initial.revision,1);
  assert.equal(initial.verifiedAt,now);assert.equal(initial.nextValidationDueAt,now+3600000);
  assert.doesNotMatch(JSON.stringify(initial),/old_access|old\+refresh|test_client_secret/);
  const p=provider();
  assert.equal((await prepareInitialManagedBotGrant({...env,TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"short"},"a","b",p.fetcher,now)).code,"configuration_invalid");
  assert.equal((await prepareInitialManagedBotGrant(env,"a","a",p.fetcher,now)).code,"credential_invalid");
  assert.equal(p.calls.length,0);
});
test("atomic generation advance uses rotated refresh pair on every subsequent trusted 401",async()=>{
  const {store,current,history}=await seed();
  const p=provider();
  const r=await renewManagedBotGrantAfter401(env,store,1,p.fetcher,now+1000);
  assert.equal(r.code,"renewed");assert.equal(r.active,false);assert.equal(r.generation,2);
  assert.equal(current().generation,2);assert.equal(current().revision,3);assert.equal(current().status,"ready");
  assert.deepEqual(history.map(v=>[v.generation,v.revision,v.status]),[[1,2,"refreshing"],[2,3,"ready"]]);
  assert.equal(current().expiresAt,now+1000+3600000);
  assert.equal(p.calls.length,2);
  const form=new URLSearchParams(p.calls[0].body);
  assert.deepEqual(Object.fromEntries(form),{grant_type:"refresh_token",refresh_token:"old+refresh/token?",client_id:"testclient",client_secret:"test_client_secret"});
  assert.equal(p.calls[1].authorization,"OAuth new_access");
  assert.doesNotMatch(JSON.stringify(current()),/new_access|new\+refresh|test_client_secret/);
  const second=provider(()=>Response.json({...refresh,access_token:"third_access",refresh_token:"third_refresh"}));
  assert.equal((await renewManagedBotGrantAfter401(env,store,2,second.fetcher,now+2000)).generation,3);
  assert.equal(new URLSearchParams(second.calls[0].body).get("refresh_token"),"new+refresh/token?");
  assert.equal((await renewManagedBotGrantAfter401(env,store,1,second.fetcher,now+3000)).code,"generation_changed");
  assert.equal(second.calls.length,2);
});
test("concurrent renewals produce at most one mutating request and no lease takeover",async()=>{
  const {store,current}=await seed();
  let unblock;const gate=new Promise(resolve=>{unblock=resolve;});
  let entered;const started=new Promise(resolve=>{entered=resolve;});
  const p=provider(async()=>{entered();await gate;return Response.json(refresh);});
  const first=renewManagedBotGrantAfter401(env,store,1,p.fetcher,now+1000);
  await started;
  assert.equal(current().status,"refreshing");
  const later=await renewManagedBotGrantAfter401(env,store,1,p.fetcher,now+86400000);
  assert.equal(later.code,"operator_recovery_required");
  unblock();assert.equal((await first).code,"renewed");
  assert.equal(p.calls.filter(v=>v.method==="POST").length,1);
});
test("unknown POST outcomes permanently fence generation until explicit operator recovery",async()=>{
  for(const onPost of [()=>{throw Error("old+refresh/token?");},()=>new Response("too many",{status:429}),()=>new Response("error",{status:500}),()=>new Response("redirect",{status:302,headers:{Location:"https://evil.invalid"}}),()=>new Response("bad json"),()=>new Response("x".repeat(20000)),()=>Response.json({...refresh,refresh_token:undefined}),()=>Response.json({...refresh,scope:[...scopes,"channel:manage:broadcast"]})]){
    const {store,current}=await seed();const p=provider(onPost);
    const r=await renewManagedBotGrantAfter401(env,store,1,p.fetcher,now+1000);
    assert.equal(r.code,"provider_uncertain");assert.equal(current().status,"uncertain");
    assert.equal(r.generation,1);assert.equal(p.calls.length,1);
    assert.equal((await renewManagedBotGrantAfter401(env,store,1,p.fetcher,now+10000000)).code,"operator_recovery_required");assert.equal(p.calls.length,1);
    assert.doesNotMatch(JSON.stringify(r),/refresh\/token|old_access/);
  }
});
test("invalid refresh grant requires operator consent; wrong validated identity rejects refresh result",async()=>{
  const a=await seed(), p=provider(()=>new Response("invalid refresh",{status:400}));
  assert.equal((await renewManagedBotGrantAfter401(env,a.store,1,p.fetcher,now+1000)).code,"reauthorization_required");
  assert.equal(a.current().status,"reauthorization_required");assert.equal(p.calls.length,1);
  const b=await seed(), q=provider(undefined,()=>Response.json({...validation,user_id:"777"}));
  assert.equal((await renewManagedBotGrantAfter401(env,b.store,1,q.fetcher,now+1000)).code,"provider_uncertain");
  assert.equal(b.current().status,"uncertain");assert.equal(q.calls.length,2);
});
test("stale claim or unknown storage writes do not permit retry",async()=>{
  const a=await seed();const p=provider();
  const rejected={...a.store,compareAndSwap:async()=>false};
  assert.equal((await renewManagedBotGrantAfter401(env,rejected,1,p.fetcher,now+1000)).code,"storage_conflict");assert.equal(p.calls.length,0);
  const unknownClaim={...a.store,compareAndSwap:async()=>{throw Error("commit ambiguous");}};
  assert.equal((await renewManagedBotGrantAfter401(env,unknownClaim,1,p.fetcher,now+1000)).code,"storage_uncertain");assert.equal(p.calls.length,0);
  const b=await seed();let cas=0;
  const unknownFinal={...b.store,compareAndSwap:async(rev,row)=>{if(++cas===2)throw Error("commit ambiguous");return b.store.compareAndSwap(rev,row);}};
  assert.equal((await renewManagedBotGrantAfter401(env,unknownFinal,1,p.fetcher,now+1000)).code,"storage_uncertain");
  assert.equal(cas,2);assert.equal(b.current().status,"refreshing");
  assert.equal((await renewManagedBotGrantAfter401(env,b.store,1,p.fetcher,now+10000)).code,"operator_recovery_required");assert.equal(p.calls.length,2);
});
test("generation, metadata, ciphertext and operator encryption key mismatch fail before provider calls",async()=>{
  const {initial,store,set}=await seed();const p=provider();
  for(const mutation of [{generation:2,revision:2},{expiresAt:initial.expiresAt+1000},{ciphertext:"wrong"},{botUserId:"7654321"}]){
    set({...initial,...mutation});
    assert.equal((await renewManagedBotGrantAfter401(env,store,mutation.generation??1,p.fetcher,now+1000)).code,"credential_invalid");
  }
  set(initial);
  assert.equal((await renewManagedBotGrantAfter401({...env,TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"wrong_operator_encryption_key_1234"},store,1,p.fetcher,now+1000)).code,"credential_invalid");
  assert.equal(p.calls.length,0);
});
test("manual same-operator replacement is encrypted, generation fenced and cannot take over refreshing row",async()=>{
  const {initial,store,current}=await seed();
  const p=provider();
  assert.equal((await prepareReplacementManagedBotGrant(env,initial,"old_access","different_refresh",p.fetcher,now+1000)).code,"candidate_unchanged");
  assert.equal((await prepareReplacementManagedBotGrant(env,{...initial,status:"refreshing",revision:2},"candidate_access","candidate_refresh",p.fetcher,now+1000)).code,"configuration_invalid");
  assert.equal(p.calls.length,0);
  const candidate=await prepareReplacementManagedBotGrant(env,initial,"candidate_access","candidate_refresh",p.fetcher,now+1000);
  assert.equal(candidate.code,"prepared");assert.equal(candidate.row.generation,2);assert.equal(candidate.row.revision,2);
  assert.equal(current().generation,1);assert.equal(p.calls.length,1);
  assert.ok(await store.compareAndSwap(initial.revision,candidate.row));
  assert.equal(current().generation,2);
  assert.doesNotMatch(JSON.stringify(candidate),/candidate_access|candidate_refresh/);
});
