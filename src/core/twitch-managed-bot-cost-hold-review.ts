/** Review-only escrow administration candidate. No paid command admission.
 * All reads and writes are exact current tenant/admin browser-session fenced. */
import type {Env} from "../types/env";
import {isSiteId} from "./site-context";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedLoyaltyReady} from "./twitch-managed-bot-loyalty-capability";

export type ManagedCostHoldReviewFlags={TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY?:string};
type ReviewCapabilityEnv=Pick<Env,"DB"|"SITE_MEMBERSHIP_ENFORCEMENT"|"TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY"|"TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY">&ManagedCostHoldReviewFlags;
type ReviewEnv=Env&ManagedCostHoldReviewFlags;
type Decision="confirmed_sent"|"confirmed_not_sent";
type State="held"|"review_required"|"settled"|"released";
export type ManagedCostHold=Readonly<{receiptNonce:string;userId:string;commandId:string;cost:number;state:State;createdAtMs:number;updatedAtMs:number;decision?:Decision;reviewedBy?:string;reason?:string}>;
export type ManagedCostAvailability=Readonly<{balance:number;held:number;available:number}>;
export type ResolveCostHoldInput={receiptNonce:string;expectedUpdatedAtMs:number;decision:Decision;reason:string};
export type ResolveCostHoldResult={ok:true;code:"resolved"|"duplicate";hold:ManagedCostHold}|{ok:false;code:"not_ready"|"invalid"|"not_found_or_conflict"};
const nonce=/^[0-9a-f]{64}$/u,user=/^[1-9][0-9]{0,31}$/u,actorId=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const integer=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const clock=(n:unknown):n is number=>integer(n)&&n<=8_640_000_000_000_000;
const readyFlag=(env:ReviewCapabilityEnv)=>env.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY==="enabled"&&managedLoyaltyReady(env)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
const requiredObjects=[
 ["table","twitch_managed_chatbot_cost_holds"],["table","twitch_managed_chatbot_cost_reviews"],["view","twitch_managed_cost_eligible"],
 ["trigger","twitch_managed_cost_ledger_guard"],["trigger","twitch_managed_cost_ledger_proof"],["trigger","twitch_managed_cost_hold_insert"],
 ["trigger","twitch_managed_cost_hold_delete"],["trigger","twitch_managed_cost_hold_settle"],["trigger","twitch_managed_cost_receipt_finalize"],
 ["trigger","twitch_managed_cost_receipt_purge"],["trigger","twitch_managed_cost_receipt_hold"],["trigger","twitch_managed_cost_review_insert_guard"],
 ["trigger","twitch_managed_cost_review_no_update"],["trigger","twitch_managed_cost_review_no_delete"],["trigger","twitch_managed_cost_review_apply"],
 ["trigger","twitch_managed_cost_hold_update_v2"]
] as const;
export async function managedCostHoldReviewReady(env:ReviewCapabilityEnv):Promise<boolean>{
 if(!readyFlag(env))return false;
 try{
  const row=await env.DB.prepare("SELECT 1 AS ready WHERE "+requiredObjects.map(()=>"(EXISTS(SELECT 1 FROM sqlite_master WHERE type=? AND name=? AND sql IS NOT NULL))").join(" AND ")+
   " AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='twitch_managed_cost_hold_update_v2' AND instr(sql,'twitch_managed_chatbot_cost_reviews')>0) AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='twitch_managed_cost_hold_update')").bind(...requiredObjects.flat()).first();
  return !!row&&readyFlag(env);
 }catch{return false;}
}
function currentFence(env:ReviewEnv,siteId:string,actor:ManagedLifecycleActor,now:number){
 if(!readyFlag(env)||!isSiteId(siteId)||!clock(now)||!actor?.host||actor.host.siteId!==siteId||!actorId.test(actor.userId)||typeof actor.sessionHash!=="string"||!actor.sessionHash)return null;
 try{return managedLifecycleRequestFence(env,siteId,actor,now);}catch{return null;}
}
type HoldRow={receipt_nonce:string|null;user_id:string;command_id:string;cost:number;state:State;created_at_ms:number;updated_at_ms:number;decision:Decision|null;actor_id:string|null;reason:string|null;expected_updated_at_ms:number|null};
const holdColumns="h.receipt_nonce,h.user_id,h.command_id,h.cost,h.state,h.created_at_ms,h.updated_at_ms,x.decision,x.actor_id,x.reason,x.expected_updated_at_ms";
const holdJoin="twitch_managed_chatbot_cost_holds h LEFT JOIN twitch_managed_chatbot_cost_reviews x ON x.site_id=h.site_id AND x.receipt_nonce=h.receipt_nonce";
function projected(row:HoldRow):ManagedCostHold{
 return {receiptNonce:row.receipt_nonce!,userId:row.user_id,commandId:row.command_id,cost:row.cost,state:row.state,createdAtMs:row.created_at_ms,updatedAtMs:row.updated_at_ms,
  ...(row.decision&&row.actor_id&&row.reason?{decision:row.decision,reviewedBy:row.actor_id,reason:row.reason}:{})};
}
/** Validate the entire bounded sample before projecting any row. Automatic
 * terminal states may lack an audit decision; manually reviewed rows must
 * match their terminal state and immutable decision proof. */
const holdRank=(state:State)=>state==="review_required"?0:state==="held"?1:2;
function validListRow(row:HoldRow,at:number):boolean{
 if(typeof row.receipt_nonce!=="string"||!nonce.test(row.receipt_nonce)||typeof row.user_id!=="string"||!user.test(row.user_id)||typeof row.command_id!=="string"||!actorId.test(row.command_id)||!integer(row.cost)||row.cost<1||row.cost>1_000_000||!["held","review_required","settled","released"].includes(row.state)||!clock(row.created_at_ms)||!clock(row.updated_at_ms)||row.created_at_ms>row.updated_at_ms||row.updated_at_ms>at)return false;
 if(row.decision===null)return row.actor_id===null&&row.reason===null&&row.expected_updated_at_ms===null;
 return (row.decision==="confirmed_sent"&&row.state==="settled"||row.decision==="confirmed_not_sent"&&row.state==="released")&&typeof row.actor_id==="string"&&actorId.test(row.actor_id)&&typeof row.reason==="string"&&row.reason.trim()===row.reason&&[...row.reason].length>=1&&[...row.reason].length<=160&&clock(row.expected_updated_at_ms)&&row.expected_updated_at_ms>=row.created_at_ms&&row.expected_updated_at_ms<=row.updated_at_ms;
}
/** Bounded review-first list; authorization sentinel distinguishes a valid
 * empty tenant from an unauthorized or revoked browser session. */
export async function listManagedCostHolds(env:ReviewEnv,siteId:string,actor:ManagedLifecycleActor,now=Date.now(),limit=100):Promise<readonly ManagedCostHold[]|null>{
 if(!integer(limit)||limit<1||limit>100||!await managedCostHoldReviewReady(env))return null;
 const fence=currentFence(env,siteId,actor,now);if(!fence)return null;
 try{
  const response=await env.DB.prepare(`WITH authorized AS MATERIALIZED(SELECT 1 WHERE ${fence.sql})
   SELECT q.* FROM authorized LEFT JOIN (SELECT ${holdColumns} FROM ${holdJoin} WHERE h.site_id=?
   ORDER BY CASE h.state WHEN 'review_required' THEN 0 WHEN 'held' THEN 1 ELSE 2 END,h.updated_at_ms DESC,h.receipt_nonce LIMIT ?) q ON 1=1`).bind(...fence.values,siteId,limit).all<HoldRow>();
  if(!Array.isArray(response.results)||!response.results.length||response.results.length>limit||!readyFlag(env))return null;
  if(response.results.length===1&&response.results[0].receipt_nonce===null)return Object.values(response.results[0]).every(v=>v===null)?[]:null;
  const rows=response.results,at=Math.max(now,Date.now());
  if(!clock(at)||!rows.every(r=>validListRow(r,at))||new Set(rows.map(r=>r.receipt_nonce)).size!==rows.length)return null;
  if(!rows.every((r,i)=>{if(!i)return true;const p=rows[i-1];return holdRank(p.state)<holdRank(r.state)||holdRank(p.state)===holdRank(r.state)&&(p.updated_at_ms>r.updated_at_ms||p.updated_at_ms===r.updated_at_ms&&p.receipt_nonce!<r.receipt_nonce!);}))return null;
  return rows.map(projected);
 }catch{return null;}
}
/** Canonical balance is not spendable balance while an unresolved hold exists.
 * This is an admin-only scope; no arbitrary public viewer account query. */
export async function readManagedCostAvailability(env:ReviewEnv,siteId:string,userId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<ManagedCostAvailability|null>{
 if(typeof userId!=="string"||!user.test(userId)||!await managedCostHoldReviewReady(env))return null;
 const fence=currentFence(env,siteId,actor,now);if(!fence)return null;
 try{
  const result=await env.DB.prepare(`WITH account AS MATERIALIZED(SELECT
   COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND user_id=?),0) AS balance,
   COALESCE((SELECT sum(cost) FROM twitch_managed_chatbot_cost_holds WHERE site_id=? AND user_id=? AND state IN ('held','review_required')),0) AS held
   WHERE ${fence.sql}) SELECT balance,held,balance-held AS available FROM account`).bind(siteId,userId,siteId,userId,...fence.values).first<ManagedCostAvailability>();
  return result&&integer(result.balance)&&result.balance<=1_000_000&&integer(result.held)&&result.held<=result.balance&&integer(result.available)&&result.available===result.balance-result.held&&readyFlag(env)?{balance:result.balance,held:result.held,available:result.available}:null;
 }catch{return null;}
}
const conflict=():ResolveCostHoldResult=>({ok:false,code:"not_found_or_conflict"});
/** Only an explicit operator-confirmed outcome. One exact version, one
 * immutable audit row, no provider action. INSERT triggers settle or release
 * atomically. Duplicate HTTP retry never applies another points entry. */
export async function resolveManagedCostHold(env:ReviewEnv,siteId:string,actor:ManagedLifecycleActor,input:ResolveCostHoldInput,now=Date.now()):Promise<ResolveCostHoldResult>{
 if(!input||typeof input.receiptNonce!=="string"||!nonce.test(input.receiptNonce)||!clock(input.expectedUpdatedAtMs)||!clock(now)||input.expectedUpdatedAtMs>now||
   (input.decision!=="confirmed_sent"&&input.decision!=="confirmed_not_sent")||typeof input.reason!=="string"||input.reason.length>320||/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(input.reason))return {ok:false,code:"invalid"};
 const reason=input.reason.normalize("NFC").trim();
 if(!reason||[...reason].length>160)return {ok:false,code:"invalid"};
 if(!await managedCostHoldReviewReady(env))return {ok:false,code:"not_ready"};
 const fence=currentFence(env,siteId,actor,now);if(!fence)return conflict();
 try{
  const written=await env.DB.prepare(`INSERT INTO twitch_managed_chatbot_cost_reviews(site_id,receipt_nonce,expected_updated_at_ms,decision,actor_id,reason,reviewed_at_ms)
   SELECT h.site_id,h.receipt_nonce,h.updated_at_ms,?,?,?,? FROM twitch_managed_chatbot_cost_holds h
   WHERE h.site_id=? AND h.receipt_nonce=? AND h.state='review_required' AND h.updated_at_ms=? AND (${fence.sql}) RETURNING receipt_nonce,decision`).bind(input.decision,actor.userId,reason,now,siteId,input.receiptNonce,input.expectedUpdatedAtMs,...fence.values).first<{receipt_nonce:string;decision:Decision}>();
  if(written&&(written.receipt_nonce!==input.receiptNonce||written.decision!==input.decision))return conflict();
  const responseFence=currentFence(env,siteId,actor,now);if(!responseFence)return conflict();
  const row=await env.DB.prepare(`SELECT ${holdColumns} FROM ${holdJoin} WHERE h.site_id=? AND h.receipt_nonce=? AND (${responseFence.sql})`)
   .bind(siteId,input.receiptNonce,...responseFence.values).first<HoldRow>();
  if(!row||!readyFlag(env)||row.decision!==input.decision||row.actor_id!==actor.userId||row.reason!==reason||row.expected_updated_at_ms!==input.expectedUpdatedAtMs||row.state!==(input.decision==="confirmed_sent"?"settled":"released"))return conflict();
  return {ok:true,code:written?"resolved":"duplicate",hold:projected(row)};
 }catch{return conflict();}
}
