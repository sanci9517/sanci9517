/** Signed managed manual reward reservation, not provider fulfillment.
 * Canonical 0045 history and debit happen in one trigger-driven statement. */
import type {Env} from "../types/env";
import {CHATBOT_VIEWER_FINITE_STOCK_LIMIT,CHATBOT_REWARD_DAILY_LIMIT,readChatbotPublicReward} from "./chatbot-rewards";
import {managedRewardReservationFence,managedCommandBindingMatches,managedCommandRuntimeAvailability,type ManagedCommandActivation,type ManagedCommandSendReservation} from "./twitch-managed-bot-command-activation";
import {stableRedemptionId} from "./chatbot-viewer-rewards";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {managedViewerRewardFlag,managedViewerRewardsReady} from "./twitch-managed-bot-viewer-rewards-capability";
import {managedCostHoldStoragePresent} from "./twitch-managed-bot-cost-command-capability";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
export type ManagedRewardReservationResult=Readonly<{status:"reserved";rewardId:string;cost:number}>|Readonly<{status:"unavailable"}>;
export async function reserveManagedViewerReward(env:Env,a:ManagedCommandActivation,r:ManagedCommandSendReservation,event:TwitchChatbotInboundEvent,rewardId:string,clock:()=>number):Promise<ManagedRewardReservationResult>{
 const unavailable={status:"unavailable"} as const;
 const ready=()=>managedTenantRuntimeAllowed(env,r.siteId)&&managedViewerRewardFlag(env)&&managedCommandBindingMatches(env,a.registration)&&managedCommandRuntimeAvailability(env)==="ready";
 if(!event.verified||event.platform!=="twitch"||event.siteId!==r.siteId||event.channelId!==r.channelUserId||event.messageId!==r.messageId||event.userId!==r.userId||
  (event.sourceChannelId!==null&&event.sourceChannelId!==r.channelUserId)||!ready())return unavailable;
 const quote=await readChatbotPublicReward(env.DB,{siteId:r.siteId},rewardId,clock());
 if(!quote)return unavailable;
 const redemptionId=await stableRedemptionId(event);
 if(!await managedViewerRewardsReady(env)||!ready())return unavailable;
 // A held command cost is not spendable, even if further paid admission
 // or review is disabled. Observe storage presence defensively and check
 // held totals in the same SQL statement as the canonical reward claim.
 const holds=await managedCostHoldStoragePresent(env.DB);
 if(holds===undefined||!ready())return unavailable;
 const spendable="COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=i.s AND platform='twitch' AND user_id=i.u),0)"+(holds?"-COALESCE((SELECT sum(cost) FROM twitch_managed_chatbot_cost_holds WHERE site_id=i.s AND user_id=i.u AND state IN ('held','review_required')),0)":"");
 const now=clock(),fence=managedRewardReservationFence(a,r,now);
 if(fence.sql==="0")return unavailable;
 const row=await env.DB.prepare(`WITH i(s,redemption,nonce,reward,revision,at,u) AS (VALUES(?,?,?,?,?,?,?)),
  eligibility AS MATERIALIZED(SELECT 1 WHERE ${fence.sql})
  INSERT INTO twitch_managed_chatbot_reward_claims(site_id,redemption_id,receipt_nonce,reward_id,reward_revision,created_at_ms)
  SELECT i.s,i.redemption,i.nonce,r.reward_id,r.revision,i.at FROM i JOIN chatbot_reward_catalog r ON r.site_id=i.s AND r.reward_id=i.reward,eligibility
  WHERE r.revision=i.revision AND r.enabled=1 AND (r.starts_at_ms IS NULL OR r.starts_at_ms<=i.at) AND (r.ends_at_ms IS NULL OR i.at<r.ends_at_ms)
   AND (${spendable})>=r.cost
   AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=i.s AND x.redemption_id=i.redemption)
   AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger x WHERE x.site_id=i.s AND x.platform='twitch' AND x.user_id=i.u AND x.source_key='spend:reward:'||i.redemption)
   AND (r.stock IS NULL OR (r.stock BETWEEN 1 AND ${CHATBOT_VIEWER_FINITE_STOCK_LIMIT} AND (SELECT count(*) FROM (SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=i.s AND x.reward_id=i.reward AND x.status IN ('reserved','review_required','fulfilled') LIMIT ${CHATBOT_VIEWER_FINITE_STOCK_LIMIT}))<r.stock))
   AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=i.s AND x.reward_id=i.reward AND x.user_id=i.u AND x.created_at_ms>i.at-r.cooldown_seconds*1000)
   AND (SELECT count(*) FROM chatbot_reward_redemptions x WHERE x.site_id=i.s AND x.created_at_ms>=i.at-i.at%86400000 AND x.created_at_ms<i.at-i.at%86400000+86400000)<${CHATBOT_REWARD_DAILY_LIMIT}
  ON CONFLICT DO NOTHING RETURNING reward_id`)
 .bind(r.siteId,redemptionId,r.nonce,rewardId,quote.revision,now,r.userId,...fence.values).first<{reward_id:string}>();
 return row?.reward_id===rewardId?{status:"reserved",rewardId,cost:quote.cost}:unavailable;
}
