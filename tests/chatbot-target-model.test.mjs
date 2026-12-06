import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveChatbotTarget, CHATBOT_TARGET_GRANT_MAX_AGE_MS } from '../src/core/chatbot-target-model.ts';
const NOW = 2_000_000_000;
function makeTarget(suffix, channelId, botId, options = {}) {
  const provider = options.provider ?? 'twitch';
  const identity = {id:`identity-${suffix}`,siteId:'site-one',provider,kind:options.kind??'custom',providerUserId:botId,generation:2,status:'active'};
  const channel = {id:`channel-${suffix}`,siteId:'site-one',provider,providerChannelId:channelId,generation:3,status:'active'};
  const binding = {id:`target-${suffix}`,siteId:'site-one',profileId:'profile-one',provider,identityId:identity.id,channelConnectionId:channel.id,generation:4,status:'active',adapterStatus:'available',capabilities:['chat.receive','chat.send','chat.reply'],grant:provider==='twitch'?{
    siteId:'site-one',provider:'twitch',channelConnectionId:channel.id,channelGeneration:3,identityId:identity.id,identityGeneration:2,broadcasterId:channelId,botId,validatedAtMs:NOW-1000,expiresAtMs:NOW+60_000,
    botScopes:['user:bot','user:read:chat','user:write:chat'],broadcasterScopes:['channel:bot'],botIsModerator:false,
  }:null};
  return {identity,channel,binding};
}
function snapshot() {
  const a=makeTarget('a','100','101'), b=makeTarget('b','200','102',{kind:'managed'});
  return {version:1,profile:{id:'profile-one',siteId:'site-one',activeRevision:7,paused:false,targetIds:['target-a','target-b'],defaultTargetId:'target-a'},identities:[a.identity,b.identity],channels:[a.channel,b.channel],bindings:[a.binding,b.binding]};
}
function event(overrides={}) {return {verified:true,siteId:'site-one',provider:'twitch',channelId:'200',botUserId:'102',identityId:'identity-b',bindingGeneration:4,eventId:'message-1',senderUserId:'555',occurredAtMs:NOW-500,sourceChannelId:null,...overrides};}
function input(selection={mode:'event',event:event()},overrides={}) {return {siteId:'site-one',expectedRevision:7,capability:'chat.send',nowMs:NOW,selection,...overrides};}
function failure(s, i, reason) {assert.deepEqual(resolveChatbotTarget(s,i),{ok:false,reason});}
test('provider events stay on their exact source channel despite other allowed targets and default', () => {
  const result=resolveChatbotTarget(snapshot(),input());
  assert.equal(result.ok,true); assert.equal(result.target.targetId,'target-b'); assert.equal(result.target.channelId,'200'); assert.equal(result.target.identityKind,'managed'); assert.equal(result.target.sourceOnly,true); assert.equal(result.target.eventId,'message-1');assert.equal(result.target.eventReceiptKey,JSON.stringify(['chatbot-event-v1','site-one','twitch','200','message-1']));
  assert.equal(result.target.activeRevision,7);assert.equal(result.target.identityGeneration,2);assert.equal(result.target.channelGeneration,3); assert.ok(Object.isFrozen(result.target)); assert.ok(!('grant' in result.target));
  const reordered=snapshot();reordered.bindings.reverse();reordered.channels.reverse();reordered.identities.reverse(); assert.deepEqual(resolveChatbotTarget(reordered,input()),result);
});
test('explicit and default routing never expand to a new target or fall back on failure', () => {
  const s=snapshot();const c=makeTarget('c','300','103');s.identities.push(c.identity);s.channels.push(c.channel);s.bindings.push(c.binding);
  const d=resolveChatbotTarget(s,input({mode:'default'}));assert.equal(d.ok,true); assert.equal(d.target.targetId,'target-a');
  const e=resolveChatbotTarget(s,input({mode:'explicit',targetId:'target-b'})); assert.equal(e.ok,true);assert.equal(e.target.targetId,'target-b');
  failure(s,input({mode:'explicit',targetId:'target-c'}),'target_not_allowed');
  failure(s,input({mode:'event',event:event({channelId:'300',botUserId:'103',identityId:'identity-c'})}),'no_target');
  failure(s,input({mode:'explicit',targetId:'*'}),'invalid_selection');
  failure(s,input({mode:'explicit',targetIds:['target-a','target-b']}),'invalid_selection');
  failure(s,input({mode:'explicit',targetId:'target-a',targetIds:['target-a','target-b']}),'invalid_selection');
  assert.equal(d.target.eventReceiptKey,null);
  s.bindings[0].status='paused';failure(s,input({mode:'default'}),'target_inactive');
  s.profile.defaultTargetId=null;failure(s,input({mode:'default'}),'no_target');
});
test('tenant and revision boundary fails closed without leaking target values', () => {
  failure(snapshot(), input(undefined,{siteId:'site-two'}),'wrong_site');
  failure(snapshot(), input({mode:'event',event:event({siteId:'site-two'})}),'wrong_site');
  failure(snapshot(),input(undefined,{expectedRevision:8}),'revision_mismatch');
  const s=snapshot(); s.profile.paused=true;failure(s,input(),'profile_paused');s.profile.paused=false;
  s.identities[0].siteId='site-two';failure(s,input(),'invalid_snapshot');
  const b=snapshot();b.bindings[0].profileId='other-profile';failure(b,input(),'invalid_snapshot');
});
test('shared chat, unverified/stale events and the wrong bot generation do not route', () => {
  failure(snapshot(),input({mode:'event',event:event({sourceChannelId:'100'})}),'source_mismatch');
  failure(snapshot(),input({mode:'event',event:event({verified:false})}),'event_unverified');
  failure(snapshot(),input({mode:'event',event:event({senderUserId:'102'})}),'bot_loop');
  failure(snapshot(),input({mode:'event',event:event({occurredAtMs:NOW-600_001})}),'event_stale');
  failure(snapshot(),input({mode:'event',event:event({occurredAtMs:NOW+30_001})}),'event_stale');
  for(const patch of [{botUserId:'101'},{identityId:'identity-a'},{bindingGeneration:3}])failure(snapshot(),input({mode:'event',event:event(patch)}),'identity_mismatch');
  const own=resolveChatbotTarget(snapshot(),input({mode:'event',event:event({sourceChannelId:'200'})}));assert.equal(own.ok,true);
});
test('conflicting active identities on a channel fail closed; paused old identity does not steal it', () => {
  const s=snapshot(); const alt=makeTarget('z','200','999');s.identities.push(alt.identity);s.channels.push(alt.channel);s.bindings.push(alt.binding);s.profile.targetIds.push('target-z');
  failure(s,input(),'target_conflict');failure(s,input({mode:'explicit',targetId:'target-a'}),'target_conflict');
  alt.binding.status='paused';assert.equal(resolveChatbotTarget(s,input()).target.targetId,'target-b');
  failure(s,input({mode:'event',event:event({botUserId:'999',identityId:'identity-z'})}),'identity_mismatch');
});
test('unsupported providers remain unavailable even with fabricated available capability and active status', () => {
  for(const provider of ['youtube','kick','tiktok','discord']) {
    const s=snapshot(), c=makeTarget('c','channel-c','bot-c',{provider});s.identities.push(c.identity);s.channels.push(c.channel);s.bindings.push(c.binding);s.profile.targetIds.push(c.binding.id);
    failure(s,input({mode:'explicit',targetId:'target-c'}),'provider_unsupported');
  }
  const s=snapshot();s.bindings[1].adapterStatus='approval_required';failure(s,input(),'adapter_unavailable');
});
test('read/write grants are independent and event execution needs both binding and provider read grants', () => {
  const s=snapshot(), b=s.bindings[1];b.grant.botScopes=['user:bot','user:read:chat'];
  failure(s,input(),'grant_required');assert.equal(resolveChatbotTarget(s,input(undefined,{capability:'chat.receive'})).ok,true);
  b.grant.botScopes=['user:bot','user:write:chat'];failure(s,input(),'grant_required');assert.equal(resolveChatbotTarget(s,input({mode:'explicit',targetId:'target-b'})).ok,true);
  failure(s,input({mode:'explicit',targetId:'target-b'},{capability:'chat.receive'}),'capability_unavailable');
  failure(s,input({mode:'default'},{capability:'chat.reply'}),'capability_unavailable');
  b.capabilities=['chat.send']; failure(s,input(),'capability_unavailable');
  b.capabilities=['chat.receive','chat.send','chat.moderate'];failure(s,input(undefined,{capability:'chat.moderate'}),'capability_unavailable');
});
test('capability gates require exact fresh grant and channel/identity generation', () => {
  for(const patch of [{siteId:'site-two'},{channelGeneration:9},{identityGeneration:3},{identityId:'identity-a'},{broadcasterId:'100'},{botId:'101'},{validatedAtMs:NOW+1},{validatedAtMs:NOW-CHATBOT_TARGET_GRANT_MAX_AGE_MS},{expiresAtMs:NOW},{broadcasterScopes:[]}]) {
    const s=snapshot();Object.assign(s.bindings[1].grant,patch);failure(s,input(),'grant_required');
  }
  const s=snapshot();s.bindings[1].grant.broadcasterScopes=[];s.bindings[1].grant.botIsModerator=true;assert.equal(resolveChatbotTarget(s,input()).ok,true);
  s.identities[1].status='consent_required';failure(s,input(),'target_inactive');
});
test('invalid IDs, dangling references and ambiguous/mismatched graph structures fail closed', () => {
  const s=snapshot();s.profile.targetIds.push('missing');failure(s,input(),'invalid_snapshot');
  const d=snapshot();d.bindings.push(d.bindings[0]);failure(d,input(),'invalid_snapshot');
  const p=snapshot();p.channels[1].provider='discord';failure(p,input(),'invalid_snapshot');
  const n=snapshot();n.channels[1].providerChannelId='not numeric';failure(n,input(),'invalid_snapshot');
  const x=snapshot();x.bindings[1].grant.botScopes=['user:bot','user:bot'];failure(x,input(),'invalid_snapshot');
  const sparse=snapshot();delete sparse.identities[0];failure(sparse,input(),'invalid_snapshot');
  failure(null,input(),'invalid_snapshot');failure(snapshot(),input(undefined,{nowMs:NaN}),'invalid_selection');
});

test('receipt intent is unchanged after identity switch and remains scoped to site/provider/channel',()=>{
 const a=resolveChatbotTarget(snapshot(),input());
 const s=snapshot();const b=s.bindings[1]; b.generation=5;s.identities[1].generation=3;s.identities[1].providerUserId='777';b.grant.identityGeneration=3;b.grant.botId='777';
 const next=resolveChatbotTarget(s,input({mode:'event',event:event({botUserId:'777',bindingGeneration:5})}));
 assert.equal(next.ok,true);assert.equal(next.target.eventReceiptKey,a.target.eventReceiptKey);
 const other=resolveChatbotTarget(snapshot(),input({mode:'event',event:event({channelId:'100',botUserId:'101',identityId:'identity-a'})}));
 assert.equal(other.ok,true);assert.notEqual(other.target.eventReceiptKey,a.target.eventReceiptKey);
});
