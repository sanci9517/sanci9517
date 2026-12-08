import type {Env} from "../types/env";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {isRequiredRole,retentionMs,roundLimit,type RequiredRole} from "./community-participation";
import {managedCommunityQueueFlag,type ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";

type AuthoringTarget={channelId:string;roundId:string;title:string;openedAtMs:number;deadlineAtMs:number|null;capacity:number;requiredRole:RequiredRole;bindingVersion:string};
type TargetRow={channelId:string;connectionId:string;grantExpiresAt:string;roundId:string;title:string;openedAtMs:number;deadlineAtMs:number|null;capacity:number;requiredRole:RequiredRole};
const textOkay=(s:unknown):s is string=>typeof s==="string"&&s.length>0&&s.length<=100&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(s);
const safeMs=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
/** One site-scoped open live game round and its current recorded channel grant.
 * Do not read the participant list, titles/rules of other rounds, or provider
 * credentials. The current actor/host/domain fence is part of the SELECT.
 * This is a draft target, NOT proof of live chat/registration/activation. */
export async function readManagedCommunityAuthoringTarget(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()){
 const flags=env as Env&ManagedCommunityFlags;
 const runtimeFlags={position:managedCommunityQueueFlag(flags,"position"),join:managedCommunityQueueFlag(flags,"join"),leave:managedCommunityQueueFlag(flags,"leave")};
 const result=(code:"disabled"|"no_owned_open_target"|"unavailable"|"target_found",target:AuthoringTarget|null=null)=>({source:"stored_community_target",providerVerified:false,code,target,runtimeFlags});
 if(!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||flags.COMMUNITY_PARTICIPATION_ENABLED!=="enabled"||flags.COMMUNITY_CHAT_INGRESS_READY!=="enabled")return result("disabled");
 if(!safeMs(now)||now>Number.MAX_SAFE_INTEGER-retentionMs)return result("unavailable");
 try{
  const fence=managedLifecycleRequestFence(env,siteId,actor,now);
  const row=await env.DB.prepare(`SELECT t.id AS connectionId,t.broadcaster_id AS channelId,t.access_token_expires_at AS grantExpiresAt,
    r.id AS roundId,r.title,r.opened_at AS openedAtMs,r.deadline_at AS deadlineAtMs,
    COALESCE(o.capacity,${roundLimit}) AS capacity,COALESCE(o.required_role,'all') AS requiredRole
    FROM site_twitch_connections t JOIN community_rounds r ON r.site_id=t.site_id
    LEFT JOIN community_round_options o ON o.round_id=r.id
    WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL
    AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
    AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>?
    AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
    AND r.kind='game' AND r.rehearsal=0 AND r.status='open' AND r.opened_at>=? AND r.opened_at<=?
    AND (r.deadline_at IS NULL OR r.deadline_at>?) AND (${fence.sql})
    ORDER BY r.opened_at DESC,r.id LIMIT 1`).bind(siteId,Math.ceil(now/1000),now-retentionMs,now,now,...fence.values).first<TargetRow>();
  if(!row)return result("no_owned_open_target");
  if(!/^[1-9]\d{0,31}$/u.test(row.channelId)||!/^[A-Za-z0-9_-]{1,80}$/u.test(row.roundId)||`community.queue.position:${row.channelId}:${row.roundId}`.length>128||!textOkay(row.title)||
    typeof row.connectionId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/u.test(row.connectionId)||typeof row.grantExpiresAt!=="string"||!Number.isFinite(Date.parse(row.grantExpiresAt))||
    !safeMs(row.openedAtMs)||row.openedAtMs<now-retentionMs||row.openedAtMs>now||row.deadlineAtMs!==null&&(!safeMs(row.deadlineAtMs)||row.deadlineAtMs<=now)||
    !Number.isSafeInteger(row.capacity)||row.capacity<1||row.capacity>roundLimit||!isRequiredRole(row.requiredRole))return result("unavailable");
  // Opaque version changes upon connection rotation, refresh, re-open, or
  // target setting edits; never serialize a connection ID, token or session.
  const version=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([siteId,row.connectionId,row.channelId,row.grantExpiresAt,row.roundId,row.title,row.openedAtMs,row.deadlineAtMs,row.capacity,row.requiredRole])));
  const bindingVersion=Array.from(new Uint8Array(version),b=>b.toString(16).padStart(2,"0")).join("");
  return result("target_found",{channelId:row.channelId,roundId:row.roundId,title:row.title,openedAtMs:row.openedAtMs,deadlineAtMs:row.deadlineAtMs,capacity:row.capacity,requiredRole:row.requiredRole,bindingVersion});
 }catch{return result("unavailable");}
}
