/** Voluntary, fixed self-only aggregate. Never expose redemption IDs, titles,
 * reasons, other viewers, profile details or the underlying proof. */
import type {Env} from "../types/env";
import type {ChatbotCommand} from "./chatbot-commands";
import type {ManagedCommandActivation} from "./twitch-managed-bot-command-activation";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedViewerRewardFlag,managedViewerRewardsReady,type ManagedViewerRewardFlags} from "./twitch-managed-bot-viewer-rewards-capability";
import type {ManagedLoyaltyFlags} from "./twitch-managed-bot-loyalty-capability";
export type RewardStatusFlags=ManagedViewerRewardFlags&ManagedLoyaltyFlags&Pick<Env,"DB"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY"|"TWITCH_MANAGED_BOT_REWARD_STATUS_READY">;
const user=/^[1-9]\d{0,31}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export function rewardStatusTarget(c:ChatbotCommand|undefined):boolean{
 return !!c&&c.rewardStatusDisclosure===true&&c.template==="{{reward.status}}"&&c.pointsCost===0&&c.actionRef===null&&c.replyMode==="reply"&&c.availability==="always"&&!c.publicListed&&!c.argumentPolicy&&!c.counterBinding&&!c.counterMutation&&!c.replyPool&&!c.quoteBinding&&!c.timeTarget&&!c.followAgeDisclosure&&!c.pointDropStatusDisclosure&&c.aliases.length===0&&/^[a-z0-9_-]+$/u.test(c.trigger)&&!c.roles.ownerBypass&&!c.roles.anyOf.length&&!c.roles.allOf.length&&!c.roles.noneOf.length&&c.globalCooldownSeconds>=5&&c.userCooldownSeconds>=15;
}
export function rewardStatusReady(env:RewardStatusFlags,siteId:string){return env.TWITCH_MANAGED_BOT_REWARD_STATUS_READY==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&managedTenantRuntimeAllowed(env,siteId)&&managedViewerRewardFlag(env);}
const index="chatbot_reward_self_status_recent";
const indexProof="EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='chatbot_reward_self_status_recent' AND tbl_name='chatbot_reward_redemptions' AND replace(replace(lower(sql),' ',''),char(10),'')='createindexchatbot_reward_self_status_recentonchatbot_reward_redemptions(site_id,platform,user_id,created_at_msdesc,redemption_iddesc)')";
export async function rewardStatusStorageReady(env:RewardStatusFlags,siteId:string){
 if(!rewardStatusReady(env,siteId)||!await managedViewerRewardsReady(env))return false;
 try{return !!await env.DB.prepare("SELECT 1 AS ready WHERE "+indexProof).first();}catch{return false;}
}
// LIMIT applies to the exact site/platform/user prefix of the dedicated index.
const snapshotSql="SELECT json_group_array(json_array(redemption_id,status_revision,status,created_at_ms)) AS snapshot FROM (SELECT redemption_id,status_revision,status,created_at_ms FROM chatbot_reward_redemptions INDEXED BY "+index+" WHERE site_id=? AND platform='twitch' AND user_id=? ORDER BY created_at_ms DESC,redemption_id DESC LIMIT 20)";
type Status="reserved"|"review_required"|"fulfilled"|"refunded";
const statuses=new Set<Status>(["reserved","review_required","fulfilled","refunded"]);
export type RewardStatusEvidence=Readonly<{siteId:string;userId:string;messageId:string;commandId:string;binding:string;observedAtMs:number;snapshot:string;text:string}>;
const issued=new WeakSet<object>();
const binding=(a:ManagedCommandActivation)=>JSON.stringify([a.registration.siteId,a.registration.channelUserId,a.registration.channelConnectionId,a.registration.attemptId,a.registration.version,a.registration.channelGeneration,a.registration.operatorGeneration,a.activationVersion,a.draftRevision]);
export async function readRewardStatusEvidence(env:RewardStatusFlags,a:ManagedCommandActivation,c:ChatbotCommand,userId:string,messageId:string,now=Date.now()):Promise<RewardStatusEvidence|undefined>{
 if(!c.enabled||!rewardStatusTarget(c)||!a.viewerRewards||!a.loyalty||!user.test(userId)||!messageId||messageId.length>128||!integer(now,0,Number.MAX_SAFE_INTEGER-15000)||!await rewardStatusStorageReady(env,a.registration.siteId))return;
 try{
  const result=await env.DB.prepare(snapshotSql).bind(a.registration.siteId,userId).first<{snapshot:string}>();
  if(!result||typeof result.snapshot!=="string"||result.snapshot.length>12000)return;
  const rows=JSON.parse(result.snapshot);if(!Array.isArray(rows)||rows.length>20)return;
  const counts:Record<Status,number>={reserved:0,review_required:0,fulfilled:0,refunded:0};const seen=new Set<string>();
  for(const row of rows){if(!Array.isArray(row)||row.length!==4||typeof row[0]!=="string"||!row[0].length||row[0].length>80||seen.has(row[0])||!integer(row[1],1,Number.MAX_SAFE_INTEGER)||!statuses.has(row[2])||!integer(row[3],0,now))return;seen.add(row[0]);counts[row[2] as Status]++;}
  const text=rows.length?"Saját utolsó "+rows.length+" beváltásod: "+counts.reserved+" függőben · "+counts.review_required+" ellenőrzés alatt · "+counts.fulfilled+" teljesítve · "+counts.refunded+" visszatérítve.":"Nincs saját beváltásod.";
  const proof=Object.freeze({siteId:a.registration.siteId,userId,messageId,commandId:c.id,binding:binding(a),observedAtMs:now,snapshot:result.snapshot,text});issued.add(proof);return proof;
 }catch{return;}
}
export function rewardStatusEvidenceValid(e:RewardStatusEvidence|undefined,a:ManagedCommandActivation,c:ChatbotCommand|undefined,userId:string,messageId:string,now:number):boolean{
 if(!rewardStatusTarget(c))return e===undefined&&!c?.rewardStatusDisclosure;
 return !!e&&issued.has(e)&&e.siteId===a.registration.siteId&&e.userId===userId&&e.messageId===messageId&&e.commandId===c?.id&&e.binding===binding(a)&&a.viewerRewards&&integer(now,e.observedAtMs,e.observedAtMs+15000);
}
export function rewardStatusFinalFence(e:RewardStatusEvidence|undefined,a:ManagedCommandActivation,c:ChatbotCommand|undefined,userId:string,messageId:string,now:number):{sql:string;args:string[]}{
 if(!rewardStatusEvidenceValid(e,a,c,userId,messageId,now))return {sql:"0",args:[]};if(!e)return {sql:"1",args:[]};
 return {sql:indexProof+" AND ("+snapshotSql+")=?",args:[e.siteId,e.userId,e.snapshot]};
}
