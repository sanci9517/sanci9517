/** Independently gated paid virtual-points native managed commands. The
 * 0071+0072 SQL must already be reviewed/installed; absence is fail closed.
 * No private command path, migration, or provider call is enabled here. */
import type {Env} from "../types/env";
import {managedCostHoldReviewReady,type ManagedCostHoldReviewFlags} from "./twitch-managed-bot-cost-hold-review";
import {managedLoyaltyReady,type ManagedLoyaltyFlags} from "./twitch-managed-bot-loyalty-capability";
export type ManagedCostCommandFlags=ManagedCostHoldReviewFlags&{TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY?:string};
type CostEnv=ManagedCostCommandFlags&ManagedLoyaltyFlags&Pick<Env,"DB"|"SITE_MEMBERSHIP_ENFORCEMENT">;
export function managedCostCommandFlag(env:Omit<CostEnv,"DB">):boolean{
 return env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY==="enabled"&&env.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&managedLoyaltyReady(env);
}
export async function managedCostCommandsReady(env:CostEnv):Promise<boolean>{
 return managedCostCommandFlag(env)&&await managedCostHoldReviewReady(env)&&managedCostCommandFlag(env);
}
/** Outstanding holds remain unavailable even when future paid admissions or
 * operational review are disabled. Storage lookup error is not absence. */
export async function managedCostHoldStoragePresent(db:Env["DB"]):Promise<boolean|undefined>{
 try{return !!await db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name='twitch_managed_chatbot_cost_holds'").first();}catch{return undefined;}
}
/** Static SQL fragments, never derived from user input. Same SELECT used by
 * the scoped signed self-balance read and exact final balance fence. */
export function managedSpendableBalanceSql(holds:boolean):string{
 return "COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND user_id=?),0)"+(holds?"-COALESCE((SELECT sum(cost) FROM twitch_managed_chatbot_cost_holds WHERE site_id=? AND user_id=? AND state IN ('held','review_required')),0)":"");
}
export function managedSpendableBalanceArgs(holds:boolean,siteId:string,userId:string):string[]{
 return holds?[siteId,userId,siteId,userId]:[siteId,userId];
}
