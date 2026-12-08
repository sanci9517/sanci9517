import type {Env} from "../types/env";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {applyManagedCommunityQueueTransition,isRequiredRole,retentionMs,roundLimit,type ManagedCommunityQueueTransition,type RequiredRole} from "./community-participation";
import type {ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";

type LifecycleEnv=Env&ManagedCommunityFlags&{TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY?:string};
type Row={connectionId:string;generation:string;channelId:string;grantExpiresAt:string;roundId:string;title:string;status:"open"|"closed";createdAtMs:number;openedAtMs:number;closedAtMs:number|null;deadlineAtMs:number|null;capacity:number;requiredRole:RequiredRole;waitingCount:number;calledCount:number;totalCount:number;headId:string|null;headLogin:string|null;headJoinedAtMs:number|null;headEventAtMs:number|null};
const keys=["connectionId","generation","channelId","grantExpiresAt","roundId","title","status","createdAtMs","openedAtMs","closedAtMs","deadlineAtMs","capacity","requiredRole","waitingCount","calledCount","totalCount","headId","headLogin","headJoinedAtMs","headEventAtMs"] as const satisfies readonly (keyof Row)[];
const id=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,80}$/u.test(s);
const channel=(s:unknown):s is string=>typeof s==="string"&&/^[1-9]\d{0,31}$/u.test(s);
const login=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_]{1,25}$/u.test(s);
const validTime=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const validCount=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=roundLimit;
const validNow=(n:number)=>validTime(n)&&n<=Number.MAX_SAFE_INTEGER-retentionMs;
const enabled=(env:LifecycleEnv,siteId:string)=>managedTenantRuntimeAllowed(env,siteId)&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&env.COMMUNITY_PARTICIPATION_ENABLED==="enabled"&&env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&env.TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY==="enabled";
/** One latest own live game round (an open round wins; a newer draft blocks
 * resuming a previously closed round). No list of participants; the admin sees
 * counts + only the head login, and never an OAuth secret, private rules or ID
 * of any participant. The SELECT is repeated inside the final UPDATE. */
function selection(env:LifecycleEnv,siteId:string,actor:ManagedLifecycleActor,now:number){
 const fence=managedLifecycleRequestFence(env,siteId,actor,now);
 return {sql:`SELECT t.id AS connectionId,g.generation AS generation,t.broadcaster_id AS channelId,t.access_token_expires_at AS grantExpiresAt,
    r.id AS roundId,r.title,r.status,r.created_at AS createdAtMs,r.opened_at AS openedAtMs,r.closed_at AS closedAtMs,r.deadline_at AS deadlineAtMs,
    COALESCE(o.capacity,${roundLimit}) AS capacity,COALESCE(o.required_role,'all') AS requiredRole,
    (SELECT COUNT(*) FROM community_entries x WHERE x.round_id=r.id AND x.status='waiting') AS waitingCount,
    (SELECT COUNT(*) FROM community_entries x WHERE x.round_id=r.id AND x.status='called') AS calledCount,
    (SELECT COUNT(*) FROM community_entries x WHERE x.round_id=r.id) AS totalCount,
    e.participant_id AS headId,e.login AS headLogin,e.joined_at AS headJoinedAtMs,e.event_at AS headEventAtMs
    FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
    JOIN community_rounds r ON r.site_id=t.site_id LEFT JOIN community_round_options o ON o.round_id=r.id
    LEFT JOIN community_entries e ON e.round_id=r.id AND e.participant_id=(SELECT x.participant_id FROM community_entries x WHERE x.round_id=r.id AND x.status='waiting' ORDER BY x.joined_at,x.participant_id LIMIT 1)
    WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL
    AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>?
    AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
    AND r.id=(SELECT x.id FROM community_rounds x WHERE x.site_id=t.site_id AND x.kind='game' AND x.rehearsal=0 ORDER BY (x.status='open') DESC,x.created_at DESC,x.rowid DESC LIMIT 1)
    AND r.kind='game' AND r.rehearsal=0 AND r.status IN ('open','closed') AND r.created_at>=? AND r.opened_at<=? AND (${fence.sql})
    LIMIT 1`,args:[siteId,Math.ceil(now/1000),now-retentionMs,now,...fence.values]};
}
function validRow(r:Row,now:number){
 return channel(r.channelId)&&id(r.roundId)&&typeof r.connectionId==="string"&&/^[A-Za-z0-9_-]{1,128}$/u.test(r.connectionId)&&/^[a-f0-9]{32}$/u.test(r.generation)&&
   typeof r.grantExpiresAt==="string"&&Number.isFinite(Date.parse(r.grantExpiresAt))&&Date.parse(r.grantExpiresAt)>now&&
   typeof r.title==="string"&&r.title.length>0&&r.title.length<=100&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(r.title)&&
   validTime(r.createdAtMs)&&r.createdAtMs>=now-retentionMs&&validTime(r.openedAtMs)&&r.openedAtMs>=r.createdAtMs&&r.openedAtMs<=now&&
   (r.status==="open"&&r.closedAtMs===null||r.status==="closed"&&validTime(r.closedAtMs)&&r.closedAtMs>=r.openedAtMs&&r.closedAtMs<=now)&&
   (r.deadlineAtMs===null||validTime(r.deadlineAtMs)&&r.deadlineAtMs>r.openedAtMs)&&validCount(r.capacity)&&r.capacity>0&&isRequiredRole(r.requiredRole)&&
   validCount(r.waitingCount)&&validCount(r.calledCount)&&validCount(r.totalCount)&&r.waitingCount+r.calledCount<=r.totalCount&&
   (r.waitingCount===0?r.headId===null&&r.headLogin===null&&r.headJoinedAtMs===null&&r.headEventAtMs===null:channel(r.headId)&&login(r.headLogin)&&validTime(r.headJoinedAtMs)&&r.headJoinedAtMs<=now&&validTime(r.headEventAtMs)&&r.headEventAtMs>=r.headJoinedAtMs&&r.headEventAtMs<=now);
}
function allowedActions(r:Row,now:number){return {next:r.status==="open"&&(r.deadlineAtMs===null||r.deadlineAtMs>now)&&r.waitingCount>0,pause:r.status==="open",resume:r.status==="closed"&&r.openedAtMs<now&&r.createdAtMs>now-retentionMs};}
async function version(siteId:string,actor:ManagedLifecycleActor,r:Row){
 // The browser's proof belongs to this exact actor/session/host, generation
 // and current round/head. Reconnection or account switch invalidates it.
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([siteId,actor.userId,actor.sessionHash,actor.host?.origin,...keys.map(k=>r[k])])));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
async function current(env:LifecycleEnv,siteId:string,actor:ManagedLifecycleActor,now:number){
 const q=selection(env,siteId,actor,now),row=await env.DB.prepare(q.sql).bind(...q.args).first<Row>();
 return row&&validRow(row,now)?row:row?undefined:null;
}
type Target={channelId:string;roundId:string;title:string;state:"open"|"expired"|"closed";openedAtMs:number;deadlineAtMs:number|null;capacity:number;requiredRole:RequiredRole;waitingCount:number;calledCount:number;totalCount:number;nextLogin:string|null;bindingVersion:string;actions:ReturnType<typeof allowedActions>};
export async function readManagedCommunityQueueLifecycle(env:LifecycleEnv,siteId:string,actor:ManagedLifecycleActor,now=Date.now()){
 const result=(code:"disabled"|"unavailable"|"no_owned_round"|"round_found",target:Target|null=null)=>({source:"stored_community_lifecycle",providerVerified:false,code,target});
 if(!enabled(env,siteId))return result("disabled");
 if(!actor.host||!validNow(now))return result("unavailable");
 try{
  const r=await current(env,siteId,actor,now);if(!r)return result(r===null?"no_owned_round":"unavailable");
  return result("round_found",{channelId:r.channelId,roundId:r.roundId,title:r.title,state:r.status==="closed"?"closed":r.deadlineAtMs!==null&&r.deadlineAtMs<=now?"expired":"open",openedAtMs:r.openedAtMs,deadlineAtMs:r.deadlineAtMs,capacity:r.capacity,requiredRole:r.requiredRole,waitingCount:r.waitingCount,calledCount:r.calledCount,totalCount:r.totalCount,nextLogin:r.headLogin,bindingVersion:await version(siteId,actor,r),actions:allowedActions(r,now)});
 }catch{return result("unavailable");}
}
type Selection={action:ManagedCommunityQueueTransition;confirmed:true;channelId:string;roundId:string;bindingVersion:string};
function validSelection(value:unknown):value is Selection{
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const v=value as Record<string,unknown>;
 return Object.keys(v).sort().join(",")==="action,bindingVersion,channelId,confirmed,roundId"&&["next","pause","resume"].includes(v.action as string)&&v.confirmed===true&&channel(v.channelId)&&id(v.roundId)&&typeof v.bindingVersion==="string"&&/^[a-f0-9]{64}$/u.test(v.bindingVersion);
}
/** Local canonical domain mutation only, no provider read/write, no activation,
 * no participant deletion or automatic retry. Every exposed observation and
 * current authorization must hold in the same statement as the update. */
export async function mutateManagedCommunityQueueLifecycle(env:LifecycleEnv,siteId:string,actor:ManagedLifecycleActor,payload:unknown){
 const fail=(code:"INVALID_COMMUNITY_LIFECYCLE"|"COMMUNITY_LIFECYCLE_DISABLED"|"COMMUNITY_LIFECYCLE_CONFLICT"|"COMMUNITY_STORAGE_UNAVAILABLE")=>({ok:false as const,code});
 if(!validSelection(payload))return fail("INVALID_COMMUNITY_LIFECYCLE");
 if(!enabled(env,siteId))return fail("COMMUNITY_LIFECYCLE_DISABLED");
 const now=Date.now();if(!actor.host||!validNow(now))return fail("COMMUNITY_LIFECYCLE_CONFLICT");
 try{
  const r=await current(env,siteId,actor,now);
  if(!r||r.channelId!==payload.channelId||r.roundId!==payload.roundId||await version(siteId,actor,r)!==payload.bindingVersion||!allowedActions(r,now)[payload.action])return fail("COMMUNITY_LIFECYCLE_CONFLICT");
  const commitNow=Date.now();if(!validNow(commitNow)||commitNow<now||!allowedActions(r,commitNow)[payload.action])return fail("COMMUNITY_LIFECYCLE_CONFLICT");
  const q=selection(env,siteId,actor,commitNow);
  const fence={sql:`EXISTS(SELECT 1 FROM (${q.sql}) q WHERE ${keys.map(k=>`q.${k} IS ?`).join(" AND ")})`,values:[...q.args,...keys.map(k=>r[k])]};
  const changed=await applyManagedCommunityQueueTransition(env.DB,siteId,r.roundId,payload.action,commitNow,r.headId,fence);
  return changed?{ok:true as const,action:payload.action}:fail("COMMUNITY_LIFECYCLE_CONFLICT");
 }catch{return fail("COMMUNITY_STORAGE_UNAVAILABLE");}
}
