/** Review-gated common-bot enforcement: exact deterministic phrase deletion
 * on the authenticated site's own non-Shared Chat message. Reserve before
 * ACK; perform no network effect until the one-shot waitUntil callback.
 * No raw chat/target user, credentials, or provider response is persisted. */
import type {Env} from '../types/env';
import {evaluateChatbotModeration,chatbotModerationRolesFromBadges} from './chatbot-moderation';
import type {TwitchChatbotInboundEvent} from './twitch-chatbot-eventsub';
import {managedModerationActivationCTEs,managedCommandBindingMatches,managedCommandRuntimeAvailability,managedCostCommandEpochOriginal,type ManagedCommandActivation} from './twitch-managed-bot-command-activation';
import {managedLifecycleRequestFence} from './twitch-managed-bot-admin-authorization';
import {managedModerationDeleteAllowed,managedModerationDeletePolicy} from './twitch-managed-bot-moderation-delete-policy';
import {managedModerationReceiptNonce} from './twitch-managed-bot-moderation-receipts';
import {readManagedRegistrationPreflight} from './twitch-managed-bot-registration-preflight';
import {verifyManagedRegistrationCurrentGrant} from './twitch-managed-bot-registration-recovery';
import {readTwitchBotChatSubscription} from './twitch-chatbot-oauth';
import {dispatchStoredManagedBotSingleDelete} from './twitch-managed-bot-renewal';
import {createManagedBotOperatorGrantStore} from './twitch-managed-bot-operator-store';
const MINUTE=60_000,DAY=86_400_000,WINDOW=300_000,LEASE=30_000;
const ID=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^[1-9]\d{0,31}$/u;
const STATUS_PREFIX='managed_delete_';
export const MANAGED_DELETE_PER_MINUTE=1,MANAGED_DELETE_PER_DAY=10;
type Fence=Readonly<{sql:string;values:readonly unknown[]}>;
export type ManagedDeleteAdmission=Readonly<{code:'ignored'|'duplicate_or_capped'|'storage_unavailable'}>|Readonly<{code:'reserved';dispatch:()=>Promise<void>}>;
const blocked=(code:'ignored'|'duplicate_or_capped'|'storage_unavailable'):ManagedDeleteAdmission=>Object.freeze({code});
async function userKeys(env:Env,a:ManagedCommandActivation,e:TwitchChatbotInboundEvent,now:number){
 const secret=env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET;if(!secret||secret.length>2048)return null;
 const encoder=new TextEncoder(),key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bucket=Math.floor(now/WINDOW);
 const hash=async(n:number)=>Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(JSON.stringify(['managed-delete-v2',a.registration.siteId,a.registration.channelUserId,a.registration.botUserId,e.userId,n])))),x=>x.toString(16).padStart(2,'0')).join('');
 return Promise.all([hash(bucket),hash(bucket-1)]);
}
type ReleaseFence=Fence&{cte:string};
function releaseFence(env:Env,a:ManagedCommandActivation,now:number):ReleaseFence|null{
 if(!managedModerationDeleteAllowed(env,a.registration.siteId)||managedCommandRuntimeAvailability(env)!=='ready'||!managedCommandBindingMatches(env,a.registration)||!a.moderationDeleteActor||!managedCostCommandEpochOriginal(a)||!Number.isSafeInteger(now))return null;
 const release=managedModerationActivationCTEs(a,now),actor=managedLifecycleRequestFence(env,a.registration.siteId,a.moderationDeleteActor,now);
 if(!release||actor.sql==='0=1')return null;
 return {cte:`WITH ${release.ctes}, moderation_actor AS MATERIALIZED(SELECT 1 WHERE ${actor.sql})`,sql:`EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND EXISTS(SELECT 1 FROM moderation_actor)`,values:[...release.values,...actor.values]};
}
/** Caller is the exact HMAC and subscription-bound managed notification
 * pipeline. The trusted immutable activation cannot be manufactured by an
 * HTTP body. Return null only for an ordinary nonmatching event. A matching
 * event never drives commands/points even when quota, role or grant fails. */
export async function prepareManagedModerationDelete(env:Env,a:ManagedCommandActivation,evt:TwitchChatbotInboundEvent,deliveryId:string,actualNow:()=>number):Promise<ManagedDeleteAdmission|null>{
 const r=a.registration,p=a.moderation,now=actualNow();
 if(!p||!managedModerationDeletePolicy(p))return null;
 if(!releaseFence(env,a,now))return blocked('ignored');
 if(evt.verified!==true||evt.siteId!==r.siteId||evt.channelId!==r.channelUserId||evt.platform!=='twitch'||evt.sourceChannelId!==null||!ID.test(evt.messageId)||!ID.test(deliveryId)||!USER.test(evt.userId)||evt.userId===r.channelUserId||evt.userId===r.botUserId||!Number.isSafeInteger(evt.occurredAtMs)||evt.occurredAtMs<a.activatedAtMs||evt.occurredAtMs>now||now-evt.occurredAtMs>MINUTE)return blocked('ignored');
 // The signed provider badge projection is authoritative for the role at
 // occurrence. Additional hard VIP exemption above the shared role floor.
 const roles=chatbotModerationRolesFromBadges(evt.badges);
 if(roles.includes('broadcaster')||roles.includes('moderator')||roles.includes('vip'))return null;
 const d=evaluateChatbotModeration({policy:p,event:{siteId:r.siteId,broadcasterId:r.channelUserId,botUserId:r.botUserId,userId:evt.userId,messageId:evt.messageId,text:evt.text,receivedAt:now,roles},enforcementEnabled:true,grantedActions:['delete'],priorConfirmedViolations:0});
 if(d.eligibleAction?.kind!=='delete'||!d.selectedRuleId||d.matches.length<1)return null;
 const leaseUntil=Math.min(now+LEASE,evt.occurredAtMs+MINUTE);if(leaseUntil<=now)return blocked('ignored');
 const nonce=managedModerationReceiptNonce(a.activationVersion),siteId=r.siteId;
 const exact=(status:string)=>({sql:`EXISTS(SELECT 1 FROM chatbot_moderation_events WHERE site_id=? AND message_id=? AND delivery_id=? AND nonce=? AND status=?)`,values:[siteId,evt.messageId,deliveryId,nonce,status]});
 try{
  const keys=await userKeys(env,a,evt,now),fence=releaseFence(env,a,actualNow());if(!keys||!fence||actualNow()>=leaseUntil)return blocked('ignored');
  const reserved=await env.DB.prepare(`${fence.cte} INSERT INTO chatbot_moderation_events(site_id,message_id,delivery_id,revision,user_key,body_digest,received_at,rule_id,match_count,proposed_action,status,nonce)
    SELECT ?,?,?,?,?,NULL,?,?,?,'delete','managed_delete_reserved',? WHERE ${fence.sql}
    AND (SELECT count(*) FROM chatbot_moderation_events WHERE site_id=? AND received_at>=? AND status GLOB 'managed_delete_*')<${MANAGED_DELETE_PER_MINUTE}
    AND (SELECT count(*) FROM chatbot_moderation_events WHERE site_id=? AND received_at>=? AND status GLOB 'managed_delete_*')<${MANAGED_DELETE_PER_DAY}
    AND NOT EXISTS(SELECT 1 FROM chatbot_moderation_events WHERE site_id=? AND user_key IN (?,?) AND received_at>=? AND status GLOB 'managed_delete_*')
    ON CONFLICT DO NOTHING`).bind(...fence.values,siteId,evt.messageId,deliveryId,p.revision,keys[0],now,d.selectedRuleId,d.matches.length,nonce,siteId,now-MINUTE,siteId,now-DAY,siteId,...keys,now-WINDOW).run();
  if(reserved.meta.changes!==1)return blocked('duplicate_or_capped');
 }catch{return blocked('storage_unavailable');}
 let used=false;
 const fresh=()=>actualNow()<leaseUntil&&releaseFence(env,a,actualNow())!==null;
 const current=async(status:string,extra?:Fence)=>{
  const f=releaseFence(env,a,actualNow()),receipt=exact(status);if(!f||!fresh())return false;
  try{return !!await env.DB.prepare(`${f.cte} SELECT 1 WHERE ${f.sql} AND ${receipt.sql}${extra?' AND '+extra.sql:''}`).bind(...f.values,...receipt.values,...(extra?.values??[])).first()&&fresh();}catch{return false;}
 };
 return Object.freeze({code:'reserved',dispatch:async()=>{
  if(used)return;used=true;
  let outcome='dispatch_cancelled',claimed=false;
  try{
   if(!await current('managed_delete_reserved'))return;
   // Revalidate both independently connected tenant and operator grants,
   // including current registration epoch. Never reuse historical attestation
   // to authorize a moderation effect after a reconnect/rotation.
   const preflight=await readManagedRegistrationPreflight(env,siteId,fetch,actualNow());
   if(!preflight.ok||!await current('managed_delete_reserved')||!await verifyManagedRegistrationCurrentGrant(env.DB,r,preflight.snapshot,preflight.grant,actualNow())||!preflight.grant.botScopes.includes('moderator:manage:chat_messages')||!preflight.grant.botScopes.includes('user:read:moderated_channels'))return;
   const provider=await readTwitchBotChatSubscription({env,broadcasterId:r.channelUserId,botUserId:r.botUserId,callback:r.callback,subscriptionId:r.subscriptionId!,beforeProviderRequest:()=>current('managed_delete_reserved')});
   if(provider?.status!=='enabled'||!await current('managed_delete_reserved'))return;
   outcome=await dispatchStoredManagedBotSingleDelete(env,createManagedBotOperatorGrantStore(env.DB),{generation:r.operatorGeneration,clientId:r.clientId,botId:r.botUserId,channelId:r.channelUserId,targetUserId:evt.userId,messageId:evt.messageId,now:actualNow,
    beforeRead:proof=>current('managed_delete_reserved',proof),
    claim:async proof=>{
     const f=releaseFence(env,a,actualNow());if(!f||!fresh())return false;
     // Exact final actor/host/registration/activation/operator-row and unique
     // receipt claim live in a single SQL statement. No retry on any error.
     const changed=await env.DB.prepare(`${f.cte} UPDATE chatbot_moderation_events SET status='managed_delete_dispatching' WHERE site_id=? AND message_id=? AND delivery_id=? AND nonce=? AND status='managed_delete_reserved' AND ${f.sql} AND ${proof.sql}`).bind(...f.values,siteId,evt.messageId,deliveryId,nonce,...proof.values).run();
     claimed=changed.meta.changes===1;
     return claimed&&fresh();
    },after:async(proof,result)=>{
     const f=releaseFence(env,a,actualNow());if(!f||!fresh())return false;
     // Exact response confirmation and still-current release/actor/operator
     // are committed atomically. No known success if that CAS is unproven.
     const done=await env.DB.prepare(`${f.cte} UPDATE chatbot_moderation_events SET status=? WHERE site_id=? AND message_id=? AND delivery_id=? AND nonce=? AND status='managed_delete_dispatching' AND ${f.sql} AND ${proof.sql}`).bind(...f.values,STATUS_PREFIX+result,siteId,evt.messageId,deliveryId,nonce,...proof.values).run();
     return done.meta.changes===1;
    }});
  }catch{outcome=claimed?'provider_uncertain':'dispatch_cancelled';}
  finally{
   // Ambiguous reservation or persistence remains consumed; no resumption
   // task exists. Successful confirmation can never be overwritten by replay.
   try{await env.DB.prepare(`UPDATE chatbot_moderation_events SET status=? WHERE site_id=? AND message_id=? AND delivery_id=? AND nonce=? AND status IN ('managed_delete_reserved','managed_delete_dispatching')`).bind(STATUS_PREFIX+outcome,siteId,evt.messageId,deliveryId,nonce).run();}catch{/* unconfirmed receipt remains a permanent replay blocker within retention */}
  }
 }});
}
