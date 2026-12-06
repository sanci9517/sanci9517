import test from "node:test";
import assert from "node:assert/strict";
import {
  prepareManagedRegistration, prepareManagedRegistrationSubmit, recordManagedRegistrationObservation,
  markManagedRegistrationUncertain, acceptManagedRegistrationChallenge, isManagedRegistrationVerified
} from "../src/core/twitch-managed-bot-registration.ts";
import {verifyTwitchChatbotEventSub} from "../src/core/twitch-chatbot-eventsub.ts";

const NOW=Date.parse("2026-12-06T12:00:00Z");
const ATTEMPT="a".repeat(32);
const CALLBACK="https://example.test/api/integrations/twitch/chatbot/webhook";
const SECRET="test-signature-secret";
const base={siteId:"site-a",channelConnectionId:"connection-a",channelUserId:"100",channelGeneration:"channel-generation-1",operatorGeneration:"operator-generation-1",botUserId:"200",clientId:"client-a",callback:CALLBACK};
const snap={...base,enabled:true,channelConnected:true,conflict:false};
const grant={...base,validatedAtMs:NOW,expiresAtMs:NOW+3600000,channelScopes:["channel:bot"],botScopes:["user:bot","user:read:chat","user:write:chat"]};
const observation={attemptId:ATTEMPT,id:"sub-a",type:"channel.chat.message",version:"1",broadcasterId:"100",botId:"200",callback:CALLBACK,status:"webhook_callback_verification_pending"};
function reserved(){const p=prepareManagedRegistration(snap,grant,ATTEMPT,NOW);assert.equal(p.ok,true);return p.record;}
function submitted(){const p=prepareManagedRegistrationSubmit(reserved(),snap,grant,NOW+1);assert.equal(p.ok,true);return p.record;}
function pending(o=observation){const p=recordManagedRegistrationObservation(submitted(),snap,o,NOW+2);assert.equal(p.ok,true);return p.record;}
async function challenge({id="sub-a",time=NOW+3,broadcaster="100",bot="200",callback=CALLBACK}={}) {
  const stamp=new Date(time).toISOString(), delivery="delivery-a";
  const body=JSON.stringify({challenge:"challenge-a",subscription:{id,status:"webhook_callback_verification_pending",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:broadcaster,user_id:bot},transport:{method:"webhook",callback}}});
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey("raw",enc.encode(SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=Buffer.from(await crypto.subtle.sign("HMAC",key,enc.encode(delivery+stamp+body))).toString("hex");
  return verifyTwitchChatbotEventSub(new Request(CALLBACK,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":"webhook_callback_verification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body}),SECRET,NOW+3);
}
test("reserve derives only one immutable binding, strips secret and rejects cross-tenant conflicts",()=>{
  const r=prepareManagedRegistration({...snap,secret:"not-in-record"},grant,ATTEMPT,NOW);
  assert.equal(r.ok,true);assert.equal(r.record.state,"reserved");assert.equal(r.record.subscriptionId,null);
  assert.equal(r.record.version,1);assert.ok(Object.isFrozen(r.record));assert.ok(!JSON.stringify(r).includes("not-in-record"));
  for(const s of [{...snap,conflict:true},{...snap,enabled:false},{...snap,channelConnected:false}])assert.deepEqual(prepareManagedRegistration(s,grant,ATTEMPT,NOW),{ok:false,code:"blocked"});
  assert.equal(prepareManagedRegistration({...snap,siteId:"site-b"},grant,ATTEMPT,NOW).code,"grant_required");
  assert.equal(prepareManagedRegistration({...snap,callback:CALLBACK+"?attempt=x"},grant,ATTEMPT,NOW).code,"invalid");
});
test("reserve and submit require fresh exact read and write grant, not generic readiness",()=>{
  for(const g of [{...grant,botScopes:["user:bot","user:read:chat"]},{...grant,channelScopes:[]},{...grant,operatorGeneration:"old"},{...grant,expiresAtMs:NOW+60000},{...grant,validatedAtMs:NOW-60001},{...grant,validatedAtMs:NOW+1},{code:"grants_verified",active:false}]){
    assert.equal(prepareManagedRegistration(snap,g,ATTEMPT,NOW).code,"grant_required");
    if(g.validatedAtMs!==NOW+1)assert.equal(prepareManagedRegistrationSubmit(reserved(),snap,g,NOW+1).code,"grant_required");
  }
  assert.equal(prepareManagedRegistrationSubmit(reserved(),{...snap,channelGeneration:"new"},grant,NOW+1).code,"stale");
});
test("CAS submit creates only one app-token transport intent, no replay after submission or timeout",()=>{
  const r=reserved(), p=prepareManagedRegistrationSubmit(r,snap,grant,NOW+1);
  assert.equal(p.ok,true);assert.equal(p.record.version,r.version+1);
  assert.deepEqual(p.intent,{broadcasterId:"100",botUserId:"200",callback:CALLBACK,type:"channel.chat.message",version:"1"});
  assert.equal(prepareManagedRegistrationSubmit(p.record,snap,grant,NOW+2).code,"state_conflict");
  assert.equal(prepareManagedRegistrationSubmit(r,snap,grant,r.expiresAtMs).code,"stale");
  const uncertain=markManagedRegistrationUncertain(p.record,NOW+5);
  assert.equal(uncertain.record.state,"uncertain");
  assert.equal(prepareManagedRegistrationSubmit(uncertain.record,snap,grant,NOW+6).code,"state_conflict");
  assert.equal(recordManagedRegistrationObservation(uncertain.record,snap,observation,NOW+6).code,"state_conflict");
});
test("a create observation from the exact attempt still cannot activate a bot",()=>{
  const r=submitted();
  for(const field of ["attemptId","id","type","version","broadcasterId","botId","callback","status"]){
    const value=field==="id"?"!bad":"mismatch";
    assert.equal(recordManagedRegistrationObservation(r,snap,{...observation,[field]:value},NOW+2).code,"provider_mismatch");
  }
  const p=pending({...observation,status:"enabled"});
  assert.equal(p.state,"pending_verification");assert.equal(isManagedRegistrationVerified(p,snap,grant,NOW+2),false);
});
test("signed unknown challenge cannot bind fixed callback; a forged projection cannot mark active",async()=>{
  const e=await challenge();
  assert.equal(acceptManagedRegistrationChallenge(submitted(),snap,e,NOW+3).code,"challenge_unbound");
  assert.equal(acceptManagedRegistrationChallenge(pending(),snap,{...e},NOW+3).code,"provider_mismatch");
  assert.equal(acceptManagedRegistrationChallenge(pending(),snap,await challenge({id:"sub-old"}),NOW+3).code,"provider_mismatch");
  assert.equal(acceptManagedRegistrationChallenge(pending(),snap,await challenge({time:NOW-1}),NOW+3).code,"stale");
});
test("bound verified HMAC challenge is versioned, no secret retained and must retain fresh exact authorization",async()=>{
  const r=pending(), result=acceptManagedRegistrationChallenge(r,snap,await challenge(),NOW+3);
  assert.equal(result.ok,true);assert.equal(result.challenge,"challenge-a");assert.equal(result.record.version,r.version+1);
  assert.ok(!JSON.stringify(result.record).includes("challenge-a"));assert.ok(isManagedRegistrationVerified(result.record,snap,grant,NOW+4));
  for(const field of ["siteId","channelConnectionId","channelGeneration","operatorGeneration","clientId","callback","botUserId","channelUserId"]){
    assert.equal(isManagedRegistrationVerified(result.record,{...snap,[field]:"changed"},grant,NOW+4),false);
  }
  assert.equal(isManagedRegistrationVerified(result.record,snap,grant,NOW+60001),false);
  assert.equal(isManagedRegistrationVerified(result.record,{...snap,conflict:true},grant,NOW+4),false);
  const retry=acceptManagedRegistrationChallenge(result.record,snap,await challenge(),NOW+5);
  assert.equal(retry.ok,true);assert.equal(retry.record.version,result.record.version+1);
  assert.equal(acceptManagedRegistrationChallenge(result.record,snap,await challenge({id:"sub-old"}),NOW+5).code,"provider_mismatch");
});
