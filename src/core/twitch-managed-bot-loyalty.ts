/** Central bot chat-activity earning path. A verified local source event +
 * immutable currently eligible managed activation are the only award inputs.
 * No watch-time estimate, Twitch reward, private runtime state, raw chat,
 * provider effect, spend or public user listing. Existing Community virtual
 * balances remain canonical and all successful earns use the same ledger.
 */
import {managedCostHoldStoragePresent,managedSpendableBalanceSql,managedSpendableBalanceArgs} from "./twitch-managed-bot-cost-command-capability";
import type {Env} from "../types/env";
import {isSiteId} from "./site-context";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {CHATBOT_POINTS_BALANCE_LIMIT,CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT,CHATBOT_POINTS_KIND} from "./chatbot-loyalty";
import {managedCommandActivationFence,managedCommandRuntimeAvailability,type ManagedCommandActivation,type ManagedCommandEnv} from "./twitch-managed-bot-command-activation";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {managedLoyaltyReady,normalizeManagedLoyaltyPolicy,MANAGED_LOYALTY_DAY_LIMIT,MANAGED_LOYALTY_RETAINED_LIMIT,MANAGED_LOYALTY_RETENTION_MS,type ManagedLoyaltyFlags} from "./twitch-managed-bot-loyalty-capability";
export {managedLoyaltyReady,type ManagedLoyaltyFlags} from "./twitch-managed-bot-loyalty-capability";
const MINUTE=60000,DAY=86400000;
// The projected storage ID may still be a raw opaque provider header. Keep
// only an independently domain/site-separated digest in managed receipts.
async function deliveryDigest(siteId:string,deliveryId:string):Promise<string>{
 const value=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["managed-loyalty-delivery-v1",siteId,deliveryId])));
 return Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,"0")).join("");
}
const ID=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^[1-9]\d{0,31}$/u;
const CONTROL=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const clock=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-MANAGED_LOYALTY_RETENTION_MS;
type DB=Env["DB"];
type LoyaltyEnv=ManagedCommandEnv & ManagedLoyaltyFlags;
const site=isSiteId;
function enabled(env:LoyaltyEnv):boolean{return managedLoyaltyReady(env)&&managedCommandRuntimeAvailability(env)==="ready";}
function validEvent(env:LoyaltyEnv,a:ManagedCommandActivation,e:TwitchChatbotInboundEvent,now:number):boolean{
 return enabled(env)&&clock(now)&&!!a&&!!e&&e.verified===true&&e.platform==="twitch"&&managedTenantRuntimeAllowed(env,e.siteId)&&e.siteId===a.registration.siteId&&
  e.channelId===a.registration.channelUserId&&a.registration.callback===env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL&&
  a.registration.clientId===env.TWITCH_CLIENT_ID&&a.registration.botUserId===env.TWITCH_MANAGED_BOT_USER_ID&&
  (e.sourceChannelId===null||e.sourceChannelId===e.channelId)&&typeof e.userId==="string"&&USER.test(e.userId)&&typeof e.messageId==="string"&&ID.test(e.messageId)&&e.userId!==a.registration.botUserId&&
  !a.config.automationUserIds.includes(e.userId)&&typeof e.text==="string"&&e.text.length<=1000&&!!e.text.trim()&&!CONTROL.test(e.text)&&[...e.text].length<=500&&clock(e.occurredAtMs)&&e.occurredAtMs>=a.activatedAtMs&&e.occurredAtMs<=now&&e.occurredAtMs>=now-MINUTE;
}
/** At most 500 receipt admissions (including bounded failures) per UTC day
 * across every managed activation at the site. The initial counter lookup is
 * O(1); per-user receipt cooldown prevents a single viewer hammering expensive
 * ledger scans. A shared hard-cap observation latches until the next UTC day.
 * The final INSERT re-evaluates all fences and triggers append the immutable
 * community ledger entry + balance in ONE SQLite transaction. Never retry an
 * uncertain storage outcome; a replay cannot append a duplicate earn.
 */
export type ManagedLoyaltyAwardResult=Readonly<{status:"applied";pointsKind:typeof CHATBOT_POINTS_KIND}>|Readonly<{status:"blocked";reason:string}>;
const blocked=(reason:string):ManagedLoyaltyAwardResult=>Object.freeze({status:"blocked",reason});
export async function awardManagedBotLoyaltyActivity(env:LoyaltyEnv,a:ManagedCommandActivation,event:TwitchChatbotInboundEvent,deliveryId:string,now=Date.now()):Promise<ManagedLoyaltyAwardResult>{
 if(!validEvent(env,a,event,now)||typeof deliveryId!=="string"||!ID.test(deliveryId))return blocked("invalid");
 const policy=normalizeManagedLoyaltyPolicy(a.loyalty);
 if(!policy)return blocked("disabled");
 try{
  const started=Date.now();
  if(managedCommandActivationFence(a,now).sql==="0")return blocked("inactive");
  const initialDay=Math.floor(now/DAY);
  const limit=await env.DB.prepare("SELECT utc_day AS day,admitted_count AS admitted,retained_count AS retained,shared_cap AS sharedCap FROM twitch_managed_chatbot_loyalty_limits WHERE site_id=?").bind(event.siteId).first<{day:number;admitted:number;retained:number;sharedCap:number}>();
  if(limit&&(limit.retained>=MANAGED_LOYALTY_RETAINED_LIMIT||limit.day>initialDay||(limit.day===initialDay&&(limit.admitted>=MANAGED_LOYALTY_DAY_LIMIT||limit.sharedCap===1))))return blocked("budget-exhausted");
  const deliveryHash=await deliveryDigest(event.siteId,deliveryId);
  const at=now+Math.max(0,Date.now()-started);
  if(!validEvent(env,a,event,at))return blocked("inactive");
  const fence=managedCommandActivationFence(a,at);if(fence.sql==="0")return blocked("inactive");
  const day=Math.floor(at/DAY),cutoff=at-policy.minIntervalSeconds*1000,r=a.registration;
  const result=await env.DB.prepare(`WITH c(s,ch,attempt,av,rev,u,msg,delivery,occurred,received,expiry,award,cap,interval,day,cutoff) AS (VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)),
   eligibility AS (SELECT c.* FROM c WHERE ${fence.sql}
    AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_loyalty_limits l WHERE l.site_id=c.s AND (l.retained_count>=${MANAGED_LOYALTY_RETAINED_LIMIT} OR l.utc_day>c.day OR (l.utc_day=c.day AND (l.admitted_count>=${MANAGED_LOYALTY_DAY_LIMIT} OR l.shared_cap=1))))
    AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_loyalty_receipts r WHERE r.site_id=c.s AND r.user_id=c.u AND r.received_at_ms>c.cutoff)
    AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_loyalty_receipts r WHERE r.site_id=c.s AND r.channel_user_id=c.ch AND r.message_id=c.msg)
    AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_loyalty_receipts r WHERE r.site_id=c.s AND r.delivery_hash=c.delivery)),
   decision AS (SELECT c.*,CASE
    WHEN EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=c.s AND e.platform='twitch' AND e.user_id=c.u AND e.source_key='activity:'||c.msg) THEN 'duplicate'
    WHEN COALESCE((SELECT b.balance FROM chatbot_loyalty_balances b WHERE b.site_id=c.s AND b.platform='twitch' AND b.user_id=c.u),0)+c.award>${CHATBOT_POINTS_BALANCE_LIMIT} THEN 'balance-cap'
    WHEN EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=c.s AND e.platform='twitch' AND e.user_id=c.u AND e.kind='earn' AND e.created_at_ms>c.cutoff) THEN 'cooldown'
    WHEN COALESCE((SELECT sum(e.delta) FROM chatbot_loyalty_ledger e WHERE e.site_id=c.s AND e.platform='twitch' AND e.user_id=c.u AND e.kind='earn' AND e.earn_day=c.day),0)+c.award>c.cap THEN 'user-cap'
    WHEN (SELECT count(*) FROM chatbot_loyalty_ledger e WHERE e.site_id=c.s AND e.platform='twitch' AND e.kind='earn' AND e.earn_day=c.day)>=${CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT} THEN 'site-cap'
    ELSE 'earned' END outcome FROM eligibility c)
   INSERT INTO twitch_managed_chatbot_loyalty_receipts(site_id,channel_user_id,attempt_id,activation_version,draft_revision,user_id,message_id,delivery_hash,occurred_at_ms,received_at_ms,expires_at_ms,award,daily_cap,min_interval_seconds,outcome)
   SELECT s,ch,attempt,av,rev,u,msg,delivery,occurred,received,expiry,award,cap,interval,outcome FROM decision WHERE 1 ON CONFLICT DO NOTHING RETURNING outcome`)
   .bind(r.siteId,r.channelUserId,r.attemptId,a.activationVersion,a.draftRevision,event.userId,event.messageId,deliveryHash,event.occurredAtMs,at,at+MANAGED_LOYALTY_RETENTION_MS,policy.award,policy.dailyCap,policy.minIntervalSeconds,day,cutoff,...fence.values)
   .first<{outcome:string}>();
  if(result?.outcome!=="earned")return blocked(result?.outcome??"duplicate-or-inactive");
  return Object.freeze({status:"applied",pointsKind:CHATBOT_POINTS_KIND});
 }catch{return blocked("storage-unavailable");}
}
/** Internal self-balance context for a verified incoming viewer event only.
 * A revoked/stale activation fails closed; no public lookup by arbitrary ID.
 * The caller may use this value only with an opted-in personal command.
 */
export async function readManagedLoyaltyBalance(env:LoyaltyEnv,a:ManagedCommandActivation,event:TwitchChatbotInboundEvent,now=Date.now()):Promise<number|undefined>{
 if(!validEvent(env,a,event,now)||!normalizeManagedLoyaltyPolicy(a.loyalty))return undefined;
 try{
  const f=managedCommandActivationFence(a,now);if(f.sql==="0")return undefined;
  const holds=await managedCostHoldStoragePresent(env.DB);if(holds===undefined)return undefined;
  const row=await env.DB.prepare(`SELECT (${managedSpendableBalanceSql(holds)}) AS balance WHERE ${f.sql}`)
   .bind(...managedSpendableBalanceArgs(holds,a.registration.siteId,event.userId),...f.values).first<{balance:number}>();
  return row&&Number.isSafeInteger(row.balance)&&row.balance>=0&&row.balance<=CHATBOT_POINTS_BALANCE_LIMIT?row.balance:undefined;
 }catch{return undefined;}
}
/** Preserve all canonical loyalty rows and balances. Only short-lived receipt
 * metadata is pruned; the per-day counter is not decremented on retention. */
export async function purgeManagedLoyaltyReceipts(db:DB,siteId:string,now=Date.now()):Promise<number>{
 if(!site(siteId)||!clock(now))return 0;
 try{const r=await db.prepare(`DELETE FROM twitch_managed_chatbot_loyalty_receipts WHERE rowid IN
  (SELECT rowid FROM twitch_managed_chatbot_loyalty_receipts WHERE site_id=? AND expires_at_ms<=? ORDER BY expires_at_ms LIMIT 200)`).bind(siteId,now).run();return r.meta.changes??0;}catch{return 0;}
}
