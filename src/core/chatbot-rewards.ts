/**
 * CB-06 — own, virtual, non-cash rewards. No provider actions, purchases,
 * random wagering or Twitch Channel Points. Callers must authenticate the
 * administrator and derive siteId/actorId server-side. Redemption and ledger
 * changes occur atomically through the additive 0045 lifecycle triggers.
 */
import { CHATBOT_POINTS_BALANCE_LIMIT, CHATBOT_POINTS_KIND, type ChatbotPointsAccount } from "./chatbot-loyalty";
const SAFE_ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const USER_ID=/^[1-9]\d{0,31}$/u;
const REWARD_ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u;
const CONTROL=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const DAY=86400000;
export const CHATBOT_REWARD_CATALOG_LIMIT=50;
export const CHATBOT_REWARD_DAILY_LIMIT=100;
export type RewardScope={siteId:string};
/** Server-derived SQL authorization guard; never sourced from a request body. */
export type RewardAdminFence={sql:string;args:string[]};
const guardSql=(f?:RewardAdminFence)=>f?" AND ("+f.sql+")":"";
const guardArgs=(f?:RewardAdminFence)=>f?.args??[];
export type RewardStatus="reserved"|"review_required"|"fulfilled"|"refunded";
export type RewardDecision="fulfilled"|"review_required"|"confirmed_failed";
export type ChatbotReward={reward_id:string;revision:number;title:string;description:string;cost:number;enabled:0|1;stock:number|null;cooldown_seconds:number;starts_at_ms:number|null;ends_at_ms:number|null;actor_id:string;updated_at_ms:number;claimed_stock?:number};
export type ChatbotRewardRedemption={redemption_id:string;platform:"twitch";user_id:string;reward_id:string;reward_revision:number;reward_title:string;reward_description:string;cost:number;active_revision:number;status:RewardStatus;status_revision:number;actor_id:string;reason:string|null;created_at_ms:number;updated_at_ms:number};
export type ChatbotRewardHistory={status_revision:number;status:RewardStatus;actor_id:string;reason:string|null;created_at_ms:number};
export type RewardMutation<T>={status:"applied"|"duplicate";pointsKind:typeof CHATBOT_POINTS_KIND;entry:T}|{status:"blocked";reason:string};
export type SaveRewardInput={rewardId:string;expectedRevision:number;title:string;description:string;cost:number;enabled:boolean;stock:number|null;cooldownSeconds:number;startsAtMs:number|null;endsAtMs:number|null;actorId:string;nowMs:number};
export type ReserveRewardInput={rewardId:string;expectedRewardRevision:number;redemptionId:string;actorId:string;nowMs:number};
export type ResolveRewardInput={redemptionId:string;expectedStatus:"reserved"|"review_required";decision:RewardDecision;actorId:string;reason:string;nowMs:number};
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const ident=(v:unknown):v is string=>typeof v==="string"&&SAFE_ID.test(v);
const rewardId=(v:unknown):v is string=>typeof v==="string"&&REWARD_ID.test(v);
const time=(v:unknown):v is number=>integer(v,0,Number.MAX_SAFE_INTEGER-DAY);
const scope=(v:RewardScope):boolean=>!!v&&ident(v.siteId);
const account=(v:ChatbotPointsAccount):boolean=>scope(v)&&v.platform==="twitch"&&typeof v.userId==="string"&&USER_ID.test(v.userId);
function plainText(v:unknown,min:number,max:number):string|null {
  if(typeof v!=="string"||v.length>2*max||CONTROL.test(v))return null;
  const normalized=v.normalize("NFC").trim();const length=[...normalized].length;
  return length>=min&&length<=max?normalized:null;
}
const blocked=<T>(reason:string):RewardMutation<T>=>({status:"blocked",reason});
const success=<T>(status:"applied"|"duplicate",entry:T):RewardMutation<T>=>({status,pointsKind:CHATBOT_POINTS_KIND,entry});
const CATALOG="reward_id,revision,title,description,cost,enabled,stock,cooldown_seconds,starts_at_ms,ends_at_ms,actor_id,updated_at_ms";
const REDEMPTION="redemption_id,platform,user_id,reward_id,reward_revision,reward_title,reward_description,cost,active_revision,status,status_revision,actor_id,reason,created_at_ms,updated_at_ms";
const readReward=(db:D1Database,s:RewardScope,id:string,f?:RewardAdminFence)=>db.prepare(`SELECT ${CATALOG} FROM chatbot_reward_catalog WHERE site_id=? AND reward_id=?${guardSql(f)}`).bind(s.siteId,id,...guardArgs(f)).first<ChatbotReward>();
const readRedemption=(db:D1Database,s:RewardScope,id:string,f?:RewardAdminFence)=>db.prepare(`SELECT ${REDEMPTION} FROM chatbot_reward_redemptions WHERE site_id=? AND redemption_id=?${guardSql(f)}`).bind(s.siteId,id,...guardArgs(f)).first<ChatbotRewardRedemption>();

/** Private admin reward list; no provider/user identity is exposed publicly. */
export async function listChatbotRewards(db:D1Database,s:RewardScope,f?:RewardAdminFence):Promise<ChatbotReward[]|null>{
  if(!scope(s))return null;
  return (await db.prepare(`SELECT ${CATALOG},(SELECT COUNT(*) FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.status IN ('reserved','review_required','fulfilled')) AS claimed_stock FROM chatbot_reward_catalog r WHERE r.site_id=?${guardSql(f)} ORDER BY enabled DESC,reward_id LIMIT ${CHATBOT_REWARD_CATALOG_LIMIT}`).bind(s.siteId,...guardArgs(f)).all<ChatbotReward>()).results;
}
/** Optimistic revision check; disabled/cost-edited items cannot rewrite reserved snapshots. No destructive deletes. */
export async function saveChatbotReward(db:D1Database,s:RewardScope,input:SaveRewardInput,f?:RewardAdminFence):Promise<RewardMutation<ChatbotReward>>{
  if(!scope(s)||!input||!rewardId(input.rewardId)||!integer(input.expectedRevision,0,Number.MAX_SAFE_INTEGER-1)||!ident(input.actorId)||!time(input.nowMs)||!integer(input.cost,1,CHATBOT_POINTS_BALANCE_LIMIT)||typeof input.enabled!=="boolean"||!(input.stock===null||integer(input.stock,0,100000))||!integer(input.cooldownSeconds,0,2592000)||!(input.startsAtMs===null||time(input.startsAtMs))||!(input.endsAtMs===null||time(input.endsAtMs))||(input.startsAtMs!==null&&input.endsAtMs!==null&&input.endsAtMs<=input.startsAtMs))return blocked("INVALID_REWARD");
  const title=plainText(input.title,1,100),description=plainText(input.description,0,500);if(title===null||description===null)return blocked("INVALID_REWARD");
  const values=[title,description,input.cost,input.enabled?1:0,input.stock,input.cooldownSeconds,input.startsAtMs,input.endsAtMs,input.actorId,input.nowMs];
  const q=input.expectedRevision===0?db.prepare(`INSERT INTO chatbot_reward_catalog(site_id,reward_id,revision,title,description,cost,enabled,stock,cooldown_seconds,starts_at_ms,ends_at_ms,actor_id,updated_at_ms)
    SELECT ?,?,1,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM chatbot_reward_catalog WHERE site_id=?)<${CHATBOT_REWARD_CATALOG_LIMIT} AND EXISTS(SELECT 1 FROM sites WHERE id=?)${guardSql(f)} ON CONFLICT DO NOTHING RETURNING ${CATALOG}`).bind(s.siteId,input.rewardId,...values,s.siteId,s.siteId,...guardArgs(f)):
    db.prepare(`UPDATE chatbot_reward_catalog SET revision=revision+1,title=?,description=?,cost=?,enabled=?,stock=?,cooldown_seconds=?,starts_at_ms=?,ends_at_ms=?,actor_id=?,updated_at_ms=? WHERE site_id=? AND reward_id=? AND revision=?${guardSql(f)} RETURNING ${CATALOG}`).bind(...values,s.siteId,input.rewardId,input.expectedRevision,...guardArgs(f));
  const row=await q.first<ChatbotReward>();if(row)return success("applied",row);
  const existing=await readReward(db,s,input.rewardId,f);
  // Replaying the same exact completed request is harmless, but stale edits
  // never overwrite a later catalog revision or differing payload.
  if(existing&&existing.revision===input.expectedRevision+1&&existing.title===title&&existing.description===description&&existing.cost===input.cost&&existing.enabled===(input.enabled?1:0)&&existing.stock===input.stock&&existing.cooldown_seconds===input.cooldownSeconds&&existing.starts_at_ms===input.startsAtMs&&existing.ends_at_ms===input.endsAtMs&&existing.actor_id===input.actorId)return success("duplicate",existing);
  return blocked(existing||input.expectedRevision!==0?"REWARD_REVISION_CONFLICT":"REWARD_CATALOG_LIMIT_OR_SCOPE");
}

/** Public-safe catalog fields only. Availability, balance and cooldown are checked atomically on redemption; no member histories or actor IDs. */
export type ChatbotPublicReward={reward_id:string;revision:number;title:string;cost:number};
const PUBLIC_REWARD="reward_id,revision,title,cost";
export const CHATBOT_VIEWER_FINITE_STOCK_LIMIT=1000;
const PUBLIC_ELIGIBLE=`enabled=1 AND (starts_at_ms IS NULL OR starts_at_ms<=?) AND (ends_at_ms IS NULL OR ?<ends_at_ms) AND (stock IS NULL OR stock BETWEEN 1 AND ${CHATBOT_VIEWER_FINITE_STOCK_LIMIT})`;
export async function listChatbotPublicRewards(db:D1Database,s:RewardScope,nowMs:number,limit=5):Promise<ChatbotPublicReward[]|null>{
  if(!scope(s)||!time(nowMs)||!integer(limit,1,5))return null;
  return (await db.prepare(`SELECT ${PUBLIC_REWARD} FROM chatbot_reward_catalog WHERE site_id=? AND ${PUBLIC_ELIGIBLE} ORDER BY reward_id LIMIT ?`).bind(s.siteId,nowMs,nowMs,limit).all<ChatbotPublicReward>()).results;
}
export async function readChatbotPublicReward(db:D1Database,s:RewardScope,id:string,nowMs:number):Promise<ChatbotPublicReward|null>{
  if(!scope(s)||!rewardId(id)||!time(nowMs))return null;
  return db.prepare(`SELECT ${PUBLIC_REWARD} FROM chatbot_reward_catalog WHERE site_id=? AND reward_id=? AND ${PUBLIC_ELIGIBLE}`).bind(s.siteId,id,nowMs,nowMs).first<ChatbotPublicReward>();
}
/** An internal receipt/outbox guard for a verified, user-initiated reward. */
export type ViewerRewardReservationGuard={messageId:string;deliveryId:string;nonce:string;activeRevision:number;workspaceUpdatedAt:number;subscriptionId:string;broadcasterId:string;botId:string;callback:string;commandId:string};
function validReserve(a:ChatbotPointsAccount,input:ReserveRewardInput):boolean{
  return account(a)&&!!input&&rewardId(input.rewardId)&&rewardId(input.redemptionId)&&integer(input.expectedRewardRevision,1,Number.MAX_SAFE_INTEGER)&&ident(input.actorId)&&time(input.nowMs);
}
function prepareReserve(db:D1Database,a:ChatbotPointsAccount,input:ReserveRewardInput,viewer?:ViewerRewardReservationGuard,f?:RewardAdminFence):D1PreparedStatement{
  // In the chat path the existing 0045 stock trigger only runs after this
  // bounded precheck. Unlimited stock does not scan historical redemptions;
  // finite viewer rewards max 1000, and a sold-out legacy reward is rejected
  // after at most 1000 covered index entries even if past stock was unlimited.
  const stock=viewer?`(r.stock IS NULL OR (r.stock BETWEEN 1 AND ${CHATBOT_VIEWER_FINITE_STOCK_LIMIT} AND (SELECT COUNT(*) FROM (SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.status IN ('reserved','review_required','fulfilled') LIMIT ${CHATBOT_VIEWER_FINITE_STOCK_LIMIT}))<r.stock))`:
    "(r.stock IS NULL OR (SELECT COUNT(*) FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.status IN ('reserved','review_required','fulfilled'))<r.stock)";
  const guard=viewer?`AND c.active_revision=? AND c.updated_at=? AND json_type(c.active_json,'$.viewerRewards.enabled')='true' AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=?
      AND EXISTS(SELECT 1 FROM chatbot_receipts rec WHERE rec.site_id=i.site_id AND rec.message_id=? AND rec.delivery_id=? AND rec.nonce=? AND rec.received_at=i.now_ms)
      AND EXISTS(SELECT 1 FROM chatbot_outbox o WHERE o.site_id=i.site_id AND o.message_id=? AND o.command_id=? AND o.revision=c.active_revision AND o.user_id=i.user_id AND o.created_at=i.now_ms AND o.status='reserved')`:"";
  return db.prepare(`WITH request(site_id,user_id,reward_id,redemption_id,reward_revision,actor_id,now_ms) AS (VALUES(?,?,?,?,?,?,?))
    INSERT INTO chatbot_reward_redemptions(site_id,redemption_id,platform,user_id,reward_id,reward_revision,reward_title,reward_description,cost,active_revision,status,status_revision,actor_id,created_at_ms,updated_at_ms)
    SELECT i.site_id,i.redemption_id,'twitch',i.user_id,r.reward_id,r.revision,r.title,r.description,r.cost,c.active_revision,'reserved',1,i.actor_id,i.now_ms,i.now_ms
    FROM request i JOIN chatbot_reward_catalog r ON r.site_id=i.site_id AND r.reward_id=i.reward_id
      JOIN chatbot_configs c ON c.site_id=i.site_id JOIN chatbot_subscriptions s ON s.site_id=i.site_id JOIN bot_connections b ON b.site_id=i.site_id JOIN site_twitch_connections t ON t.site_id=i.site_id
      LEFT JOIN chatbot_loyalty_balances p ON p.site_id=i.site_id AND p.platform='twitch' AND p.user_id=i.user_id
    WHERE c.paused=0 AND c.active_revision IS NOT NULL AND json_type(c.active_json,'$.loyalty.enabled')='true' AND s.status='enabled' AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND t.status='connected' AND t.broadcaster_id=s.broadcaster_id AND i.user_id<>s.bot_id
      AND r.revision=i.reward_revision AND r.enabled=1 AND (r.starts_at_ms IS NULL OR r.starts_at_ms<=i.now_ms) AND (r.ends_at_ms IS NULL OR i.now_ms<r.ends_at_ms)
      AND COALESCE(p.balance,0)>=r.cost AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=i.site_id AND x.redemption_id=i.redemption_id)
      AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger l WHERE l.site_id=i.site_id AND l.platform='twitch' AND l.user_id=i.user_id AND l.source_key='spend:reward:'||i.redemption_id)
      AND ${stock}
      AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.user_id=i.user_id AND x.created_at_ms>i.now_ms-r.cooldown_seconds*1000)
      AND (SELECT COUNT(*) FROM chatbot_reward_redemptions x WHERE x.site_id=i.site_id AND x.created_at_ms>=i.now_ms-i.now_ms%86400000 AND x.created_at_ms<i.now_ms-i.now_ms%86400000+86400000)<${CHATBOT_REWARD_DAILY_LIMIT}
      ${guard}${guardSql(f)}
    RETURNING ${REDEMPTION}`).bind(a.siteId,a.userId,input.rewardId,input.redemptionId,input.expectedRewardRevision,input.actorId,input.nowMs,...(viewer?[viewer.activeRevision,viewer.workspaceUpdatedAt,viewer.subscriptionId,viewer.broadcasterId,viewer.botId,viewer.callback,viewer.messageId,viewer.deliveryId,viewer.nonce,viewer.messageId,viewer.commandId]:[]),...guardArgs(f));
}
/** The caller must put this statement in the same D1 batch as the durable receipt and shared outbox reservation. */
export function prepareChatbotViewerRewardReservation(db:D1Database,a:ChatbotPointsAccount,input:ReserveRewardInput,guard:ViewerRewardReservationGuard):D1PreparedStatement|null{
  if(!validReserve(a,input)||!guard||!/^viewer-[0-9a-f]{64}$/u.test(input.redemptionId)||input.actorId!==`viewer:${a.userId}`||
    !ident(guard.messageId)||!ident(guard.deliveryId)||!ident(guard.nonce)||!integer(guard.activeRevision,1,Number.MAX_SAFE_INTEGER)||!time(guard.workspaceUpdatedAt)||!ident(guard.subscriptionId)||
    typeof guard.broadcasterId!=="string"||!USER_ID.test(guard.broadcasterId)||typeof guard.botId!=="string"||!USER_ID.test(guard.botId)||guard.broadcasterId===guard.botId||a.userId===guard.botId||
    typeof guard.callback!=="string"||guard.callback.length>2048||!guard.callback.startsWith("https://")||guard.commandId!=="builtin-viewer-reward-redeem")return null;
  return prepareReserve(db,a,input,guard);
}
/**
 * Explicit operator-approved reservation. `redemptionId` is a stable unique
 * request id scoped to the site, not a provider ID; reuse it on a lost HTTP
 * response to read the outcome, never generate a second debit blindly.
 * No provider calls; charge and reserved snapshot are one SQLite transaction.
 */
export async function reserveChatbotReward(db:D1Database,a:ChatbotPointsAccount,input:ReserveRewardInput,f?:RewardAdminFence):Promise<RewardMutation<ChatbotRewardRedemption>>{
  if(!validReserve(a,input))return blocked("INVALID_REDEMPTION");
  const row=await prepareReserve(db,a,input,undefined,f).first<ChatbotRewardRedemption>();
  if(row)return success("applied",row);
  const previous=await readRedemption(db,a,input.redemptionId,f);
  if(previous)return previous.user_id===a.userId&&previous.platform===a.platform&&previous.reward_id===input.rewardId&&previous.reward_revision===input.expectedRewardRevision?success("duplicate",previous):blocked("REDEMPTION_ID_CONFLICT");
  // Eligibility can change concurrently; do not claim a precise diagnosis
  // from a separate read after a failed atomic reservation.
  return blocked("REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS");
}
/** Finalization remains possible while paused so operators can reconcile already reserved rewards. */
export async function resolveChatbotReward(db:D1Database,s:RewardScope,input:ResolveRewardInput,f?:RewardAdminFence):Promise<RewardMutation<ChatbotRewardRedemption>>{
  if(!scope(s)||!input||!rewardId(input.redemptionId)||!ident(input.actorId)||!time(input.nowMs)||!["reserved","review_required"].includes(input.expectedStatus)||!["fulfilled","review_required","confirmed_failed"].includes(input.decision)||input.expectedStatus===input.decision)return blocked("INVALID_REWARD_DECISION");
  const reason=plainText(input.reason,1,256);if(reason===null)return blocked("INVALID_REWARD_REASON");
  const status:RewardStatus=input.decision==="confirmed_failed"?"refunded":input.decision;
  const row=await db.prepare(`UPDATE chatbot_reward_redemptions SET status=?,status_revision=status_revision+1,actor_id=?,reason=?,updated_at_ms=?
    WHERE site_id=? AND redemption_id=? AND status=? AND updated_at_ms<=?
      AND (?<>'refunded' OR COALESCE((SELECT balance FROM chatbot_loyalty_balances p WHERE p.site_id=chatbot_reward_redemptions.site_id AND p.platform=chatbot_reward_redemptions.platform AND p.user_id=chatbot_reward_redemptions.user_id),0)+cost<=${CHATBOT_POINTS_BALANCE_LIMIT})${guardSql(f)}
    RETURNING ${REDEMPTION}`).bind(status,input.actorId,reason,input.nowMs,s.siteId,input.redemptionId,input.expectedStatus,input.nowMs,status,...guardArgs(f)).first<ChatbotRewardRedemption>();
  if(row)return success("applied",row);
  const previous=await readRedemption(db,s,input.redemptionId,f);
  if(previous?.status===status&&previous.actor_id===input.actorId&&previous.reason===reason)return success("duplicate",previous);
  if(status==="refunded"&&previous?.status===input.expectedStatus)return blocked("REFUND_BLOCKED_BALANCE_LIMIT_OR_STALE_TIME");
  return blocked("REWARD_STATE_CONFLICT");
}

/** Bounded private admin surfaces. Use the cursor for older claims. */
export async function listChatbotRedemptions(db:D1Database,s:RewardScope,options:{limit?:number;status?:RewardStatus;before?:{createdAtMs:number;redemptionId:string}}={},f?:RewardAdminFence):Promise<ChatbotRewardRedemption[]|null>{
  const limit=options?.limit??50,filter=options?.status,before=options?.before;
  if(!scope(s)||!integer(limit,1,100)||(filter!==undefined&&!["reserved","review_required","fulfilled","refunded"].includes(filter))||(before&&(!time(before.createdAtMs)||!rewardId(before.redemptionId))))return null;
  return (await db.prepare(`SELECT ${REDEMPTION} FROM chatbot_reward_redemptions WHERE site_id=? ${filter?"AND status=?":""} ${before?"AND (created_at_ms<? OR (created_at_ms=? AND redemption_id<?))":""} ${guardSql(f)} ORDER BY created_at_ms DESC,redemption_id DESC LIMIT ?`).bind(s.siteId,...(filter?[filter]:[]),...(before?[before.createdAtMs,before.createdAtMs,before.redemptionId]:[]),...guardArgs(f),limit).all<ChatbotRewardRedemption>()).results;
}
export async function readChatbotRewardHistory(db:D1Database,s:RewardScope,id:string,f?:RewardAdminFence):Promise<ChatbotRewardHistory[]|null>{
  if(!scope(s)||!rewardId(id))return null;
  return (await db.prepare("SELECT status_revision,status,actor_id,reason,created_at_ms FROM chatbot_reward_history WHERE site_id=? AND redemption_id=?"+guardSql(f)+" ORDER BY status_revision LIMIT 3").bind(s.siteId,id,...guardArgs(f)).all<ChatbotRewardHistory>()).results;
}

export const CHATBOT_LOYALTY_LEVELS=[{level:1,minimum:0,badge:"Kezdő"},{level:2,minimum:100,badge:"Aktív"},{level:3,minimum:500,badge:"Törzstag"},{level:4,minimum:2000,badge:"Veterán"},{level:5,minimum:10000,badge:"Legenda"}] as const;
/** Earn-only progress; admin adjustments, spending and refunds never inflate
 * levels. Exactly 10,000 earned points saturate the fixed highest level. */
export function projectChatbotLoyaltyLevel(earned:unknown){
  if(typeof earned!=="number"||!Number.isSafeInteger(earned)||earned<0||earned>1000000)return null;
  const progress=Math.min(earned,10000);const current=[...CHATBOT_LOYALTY_LEVELS].reverse().find(x=>progress>=x.minimum)!;
  const next=CHATBOT_LOYALTY_LEVELS.find(x=>x.level===current.level+1)??null;
  return {pointsKind:CHATBOT_POINTS_KIND,basis:"verified_activity_earn_only" as const,earnedProgressCapped:progress,level:current.level,badge:current.badge,nextLevelAt:next?.minimum??null};
}
/** Bounded indexed sample: each verified earn is positive, so 10,000 rows
 * are sufficient to establish the capped level, not exact lifetime XP. */
export async function readChatbotLoyaltyLevel(db:D1Database,a:ChatbotPointsAccount){
  if(!account(a))return null;
  const row=await db.prepare("SELECT COALESCE(SUM(delta),0) AS earned FROM (SELECT delta FROM chatbot_loyalty_ledger WHERE site_id=? AND platform=? AND user_id=? AND earn_day IS NOT NULL AND kind='earn' LIMIT 10000)").bind(a.siteId,a.platform,a.userId).first<{earned:number}>();
  return row?projectChatbotLoyaltyLevel(row.earned):null;
}
