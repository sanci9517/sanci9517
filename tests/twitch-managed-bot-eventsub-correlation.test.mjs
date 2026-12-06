import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {deriveManagedTwitchEventSubSecret,verifyManagedTwitchRegistrationChallenge,managedTwitchChallengeResponse} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";
const ROOT="test-only-not-prod-secret-root-material";
const NOW=Date.parse("2026-12-06T12:00:00Z");
const base={schema:1,siteId:"site-a",channelConnectionId:"connection-a",channelUserId:"100",channelGeneration:"channel-gen",operatorGeneration:"1",botUserId:"200",clientId:"client",callback:"https://creator.test/api/integrations/twitch/chatbot/webhook",attemptId:"a".repeat(32),createdAtMs:NOW,expiresAtMs:NOW+120000,updatedAtMs:NOW+1,version:2,state:"submitted",subscriptionId:null};
function request(secret,{time=NOW+2,id="provider-sub",broadcaster="100",bot="200",callback=base.callback}={}){
 const stamp=new Date(time).toISOString(),delivery="delivery-a";
 const body=JSON.stringify({challenge:"challenge-a",subscription:{id,type:"channel.chat.message",version:"1",status:"webhook_callback_verification_pending",condition:{broadcaster_user_id:broadcaster,user_id:bot},transport:{method:"webhook",callback}}});
 const signature=createHmac("sha256",secret).update(delivery+stamp+body).digest("hex");
 return new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Type":"webhook_callback_verification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1","Twitch-Eventsub-Message-Signature":"sha256="+signature},body});
}
test("per-attempt secret is deterministic and domain-separated by every identity and generation",async()=>{
 const secret=await deriveManagedTwitchEventSubSecret(ROOT,base);assert.match(secret,/^[0-9a-f]{64}$/);assert.notEqual(secret,ROOT);
 assert.equal(await deriveManagedTwitchEventSubSecret(ROOT,{...base,state:"pending_verification",version:3,subscriptionId:"provider-sub",updatedAtMs:NOW+3}),secret);
 for(const [field,value] of [["siteId","site-b"],["clientId","other"],["channelConnectionId","other"],["channelUserId","999"],["channelGeneration","new"],["botUserId","300"],["operatorGeneration","2"],["callback",base.callback.replace("creator.test","other.test")],["attemptId","b".repeat(32)]]){
  assert.notEqual(await deriveManagedTwitchEventSubSecret(ROOT,{...base,[field]:value}),secret);
 }
 await assert.rejects(deriveManagedTwitchEventSubSecret("weak",base),/UNCONFIGURED/);
 await assert.rejects(deriveManagedTwitchEventSubSecret(ROOT,{...base,callback:base.callback+"?attempt=x"}),/INVALID/);
});
test("early unknown provider ID is cryptographically correlated to submitted attempt only",async()=>{
 const secret=await deriveManagedTwitchEventSubSecret(ROOT,base);
 const proof=await verifyManagedTwitchRegistrationChallenge(request(secret),ROOT,base,NOW+3);
 assert.deepEqual(proof,{attemptId:base.attemptId,subscriptionId:"provider-sub",deliveryId:"delivery-a",occurredAtMs:NOW+2});
 assert.ok(Object.isFrozen(proof));assert.doesNotMatch(JSON.stringify(proof),/challenge-a|test-only/);
 assert.equal(managedTwitchChallengeResponse(proof,base),"challenge-a");
 assert.throws(()=>managedTwitchChallengeResponse({...proof},base),/UNVERIFIED/);
 assert.throws(()=>managedTwitchChallengeResponse(proof,{...base,version:3}),/UNVERIFIED/);
 for(const r of [{...base,state:"reserved"},{...base,state:"uncertain"},{...base,attemptId:"b".repeat(32)},{...base,operatorGeneration:"2"},{...base,state:"pending_verification",subscriptionId:"other"}]){
  await assert.rejects(verifyManagedTwitchRegistrationChallenge(request(secret),ROOT,r,NOW+3));
 }
 await assert.rejects(verifyManagedTwitchRegistrationChallenge(request(ROOT),ROOT,base,NOW+3),/SIGNATURE_INVALID/);
 await assert.rejects(verifyManagedTwitchRegistrationChallenge(request(secret,{broadcaster:"999"}),ROOT,base,NOW+3),/BINDING_MISMATCH/);
 await assert.rejects(verifyManagedTwitchRegistrationChallenge(request(secret,{time:NOW}),ROOT,base,NOW+3),/CHALLENGE_MISMATCH/);
 await assert.rejects(verifyManagedTwitchRegistrationChallenge(request(secret),ROOT,base,base.expiresAtMs),/ATTEMPT_NOT_PENDING/);
});
