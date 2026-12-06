import test from "node:test";
import assert from "node:assert/strict";
import { verifyConfiguredManagedBotCredential, verifyManagedBotRotationCandidate, planManagedBotCredentialMaintenance } from "../src/core/twitch-managed-bot-credentials.ts";
const now=Date.parse("2030-01-01T00:00:00Z");
const bindings={TWITCH_CLIENT_ID:"testclient",TWITCH_MANAGED_BOT_USER_ID:"1234567",TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:"existing_secret_token"};
const grants=["user:read:chat","user:write:chat","user:bot"];
const payload={client_id:"testclient",user_id:"1234567",login:"sanci_bot",scopes:grants,expires_in:7200};
function provider(reply=()=>Response.json(payload)){
  let calls=[];
  const fetcher=async (url,options)=>{
    calls.push({url,method:options.method,authorization:options.headers.Authorization,redirect:options.redirect});
    assert.ok(options.signal);return reply();
  };
  return {calls,fetcher};
}
function assertReadOnly(calls,token){
  assert.deepEqual(calls,[{url:"https://id.twitch.tv/oauth2/validate",method:"GET",authorization:`OAuth ${token}`,redirect:"manual"}]);
}
test("invalid or missing operator configuration and malformed credential fail before network",async()=>{
  const {fetcher,calls}=provider();
  for(const [env,code] of [[{}, "operator_unconfigured"],[{...bindings,TWITCH_MANAGED_BOT_USER_ID:"123x"},"operator_unconfigured"],[{...bindings,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:undefined},"credential_missing"],[{...bindings,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:"a\nb"},"credential_invalid"]]){
    const r=await verifyConfiguredManagedBotCredential(env,fetcher,now);
    assert.equal(r.code,code);assert.equal(r.active,false);
  }
  assert.equal((await verifyConfiguredManagedBotCredential(bindings,fetcher,NaN)).code,"clock_invalid");
  assert.deepEqual(calls,[]);
});
test("configured operator can validate even without enablement; report has hourly freshness and no secret",async()=>{
  const {fetcher,calls}=provider();
  const r=await verifyConfiguredManagedBotCredential(bindings,fetcher,now);
  assertReadOnly(calls,bindings.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN);
  assert.equal(r.code,"verified");assert.equal(r.purpose,"configured");assert.equal(r.active,false);
  assert.equal(r.verifiedAt,now);assert.equal(r.expiresAt,now+7200000);assert.equal(r.nextValidationDueAt,now+3600000);
  assert.equal(planManagedBotCredentialMaintenance(r,now),"no_action");
  assert.equal(planManagedBotCredentialMaintenance(r,now+3600000),"verify_now");
  assert.equal(planManagedBotCredentialMaintenance(r,now-1),"verify_now");
  assert.doesNotMatch(JSON.stringify(r),/existing_secret_token|1234567|sanci_bot|testclient/);
  assert.ok(Object.isFrozen(r));assert.ok(Object.isFrozen(r.missingScopes));
});
test("bind credential to configured app and bot identity, rejecting app access token and spoofed login",async()=>{
  for(const override of [{user_id:"7654321"},{client_id:"otherclient"},{user_id:null,login:null},{login:"bad\nname"}]){
    const {fetcher,calls}=provider(()=>Response.json({...payload,...override}));
    const r=await verifyConfiguredManagedBotCredential(bindings,fetcher,now);
    assert.equal(r.code,"identity_mismatch");assert.equal(planManagedBotCredentialMaintenance(r,now),"reauthorize_operator");assertReadOnly(calls,bindings.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN);
  }
});
test("require exact least-privilege chat scopes, safely reporting known missing scopes and extra count",async()=>{
  const missing=provider(()=>Response.json({...payload,scopes:["user:write:chat","user:bot"]}));
  const r=await verifyConfiguredManagedBotCredential(bindings,missing.fetcher,now);
  assert.equal(r.code,"scope_missing");assert.deepEqual(r.missingScopes,["user:read:chat"]);
  const extra=provider(()=>Response.json({...payload,scopes:[...grants,"moderator:manage:banned_users","channel:manage:broadcast"]}));
  const e=await verifyConfiguredManagedBotCredential(bindings,extra.fetcher,now);
  assert.equal(e.code,"scope_excess");assert.equal(e.unexpectedScopeCount,2);assert.equal(planManagedBotCredentialMaintenance(e,now),"review_least_privilege");
  assert.doesNotMatch(JSON.stringify(e),/moderator:manage|channel:manage/);
  const duplicate=provider(()=>Response.json({...payload,scopes:[...grants,"user:bot"]}));
  assert.equal((await verifyConfiguredManagedBotCredential(bindings,duplicate.fetcher,now)).code,"verified");
});
test("expiry margin and near expiration revalidation never extend token lifetime",async()=>{
  const nearly=provider(()=>Response.json({...payload,expires_in:60}));
  const r=await verifyConfiguredManagedBotCredential(bindings,nearly.fetcher,now);
  assert.equal(r.code,"expires_soon");assert.equal(r.expiresAt,now+60000);assert.equal(r.nextValidationDueAt,null);
  assert.equal(planManagedBotCredentialMaintenance(r,now),"prepare_rotation");
  const short=provider(()=>Response.json({...payload,expires_in:61}));
  const s=await verifyConfiguredManagedBotCredential(bindings,short.fetcher,now);
  assert.equal(s.code,"verified");assert.equal(s.nextValidationDueAt,now+1000);
  assert.equal(planManagedBotCredentialMaintenance(s,now+1000),"verify_now");
});
test("reject provider failure and malicious response without retries or disclosure",async()=>{
  for(const [reply,code] of [[()=>new Response("invalid",{status:401}),"credential_invalid"],[()=>new Response("quota",{status:429}),"provider_rate_limited"],
    [()=>new Response("redirect",{status:302,headers:{Location:"https://evil.invalid"}}),"provider_unavailable"],
    [()=>new Response("x".repeat(17000)),"provider_unavailable"],
    [()=>new Response("{}",{headers:{"content-length":"17000"}}),"provider_unavailable"],
    [()=>new Response("{"),"provider_unavailable"],
    [()=>Response.json({...payload,expires_in:"700"}),"provider_unavailable"],
    [()=>Response.json({...payload,expires_in:1e11}),"provider_unavailable"],
    [()=>Response.json({...payload,scopes:"user:bot"}),"provider_unavailable"],
    [()=>{throw Error("existing_secret_token");},"provider_unavailable"]]){
    const {fetcher,calls}=provider(reply);
    const r=await verifyConfiguredManagedBotCredential(bindings,fetcher,now);
    assert.equal(r.code,code);assertReadOnly(calls,bindings.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN);
    assert.doesNotMatch(JSON.stringify(r),/existing_secret_token/);
  }
});
test("rotation candidate must be distinct, same account, fresh and least privilege; never changes bindings",async()=>{
  const {fetcher,calls}=provider();
  const unchanged=await verifyManagedBotRotationCandidate(bindings,bindings.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN,fetcher,now);
  assert.equal(unchanged.code,"candidate_unchanged");assert.deepEqual(calls,[]);
  const snapshot={...bindings};
  const candidate="replacement_secret";
  const r=await verifyManagedBotRotationCandidate(bindings,candidate,fetcher,now);
  assertReadOnly(calls,candidate);assert.equal(r.code,"verified");assert.equal(r.purpose,"rotation_candidate");assert.equal(r.active,false);
  assert.equal(planManagedBotCredentialMaintenance(r,now),"candidate_ready_for_operator");
  assert.equal(planManagedBotCredentialMaintenance(r,now+3600000),"verify_now");
  assert.deepEqual(bindings,snapshot);assert.doesNotMatch(JSON.stringify(r),/replacement_secret|existing_secret_token/);
  const wrong=provider(()=>Response.json({...payload,user_id:"999"}));
  assert.equal((await verifyManagedBotRotationCandidate(bindings,candidate,wrong.fetcher,now)).code,"identity_mismatch");
});
