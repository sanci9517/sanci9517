/** A separately reviewed migration and explicit opt-in flag are mandatory. */
import type {Env} from "../types/env";
import {managedLoyaltyReady,type ManagedLoyaltyFlags} from "./twitch-managed-bot-loyalty-capability";
export type ManagedViewerRewardFlags={TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY?:string};
export const MANAGED_VIEWER_REWARD_COMMANDS={balance:"builtin-viewer-reward-pont",catalog:"builtin-viewer-reward-catalog",redeem:"builtin-viewer-reward-redeem"} as const;
export const MANAGED_VIEWER_REWARD_IDS=Object.freeze(Object.values(MANAGED_VIEWER_REWARD_COMMANDS));
export const MANAGED_VIEWER_REWARD_DAILY_LIMIT=100;
export const MANAGED_VIEWER_REWARD_GLOBAL_COOLDOWN=2, MANAGED_VIEWER_REWARD_USER_COOLDOWN=15;
export function managedViewerRewardFlag(env:ManagedViewerRewardFlags&ManagedLoyaltyFlags):boolean{
 return env.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY==="enabled"&&managedLoyaltyReady(env);
}
export async function managedViewerRewardsReady(env:ManagedViewerRewardFlags&ManagedLoyaltyFlags&Pick<Env,"DB">):Promise<boolean>{
 if(!managedViewerRewardFlag(env))return false;
 try{
  const row=await env.DB.prepare(`SELECT 1 AS ready WHERE EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='twitch_managed_chatbot_reward_claims')
   AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='view' AND name='twitch_managed_reward_eligible')
   AND (EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='chatbot_reward_reservation_guard_v2' AND instr(sql,'twitch_managed_reward_eligible')>0)
    OR (EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='chatbot_reward_reservation_guard_v3' AND instr(sql,'twitch_managed_reward_eligible')>0 AND instr(sql,'twitch_viewer_web_reward_eligible')>0)
     AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='view' AND name='twitch_viewer_web_reward_eligible')
     AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='twitch_viewer_web_reward_claims')
     AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='twitch_viewer_web_reward_claim_apply')))
   AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='twitch_managed_reward_claim_apply')
   AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='chatbot_reward_reservation_guard')`).first();
  return !!row&&managedViewerRewardFlag(env);
 }catch{return false;}
}
export function managedViewerRewardCommandId(id:string):boolean{return (MANAGED_VIEWER_REWARD_IDS as readonly string[]).includes(id);}
