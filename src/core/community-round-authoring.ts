/** Exact local Creator-owned free community round authoring. Provider actions,
 * live consent, draw selection and publication are explicitly out of scope. */
import type {Env as BaseEnv} from "../types/env";
import type {ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";
type Env=BaseEnv & ManagedCommunityFlags;
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {retentionMs,roundLimit} from "./community-participation";
type Kind="game"|"giveaway";
type Role="all"|"subscriber"|"vip"|"moderator";
type Plan={title:string;rules:string;capacity:number;requiredRole:Role;deadlineAtMs:number};
export type RoundAuthoringAction={action:"create";kind:Kind;expectedVersion:string;requestId:string;plan:Plan}|{action:"open"|"close"|"cancel";kind:Kind;expectedVersion:string;requestId:string;roundId:string};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
const text=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=min&&[...v].length<=max&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(v);
const kind=(v:unknown):v is Kind=>v==="game"||v==="giveaway";
const role=(v:unknown):v is Role=>["all","subscriber","vip","moderator"].includes(v as string);
export function validRoundPlan(k:Kind,v:unknown):v is Plan{
 if(!exact(v,["title","rules","capacity","requiredRole","deadlineAtMs"]))return false;const p=v as Plan;
 return text(p.title,1,100)&&text(p.rules,k==="giveaway"?1:0,2000)&&integer(p.capacity,1,roundLimit)&&role(p.requiredRole)&&integer(p.deadlineAtMs,1,Number.MAX_SAFE_INTEGER)&&(k==="game"||p.capacity===roundLimit&&p.requiredRole==="all");
}
export function validRoundAction(v:unknown):v is RoundAuthoringAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as RoundAuthoringAction;
 if(!kind(a.kind)||typeof a.requestId!=="string"||!uuid.test(a.requestId)||typeof a.expectedVersion!=="string"||!hex.test(a.expectedVersion))return false;
 return a.action==="create"?exact(v,["action","kind","expectedVersion","requestId","plan"])&&validRoundPlan(a.kind,a.plan):["open","close","cancel"].includes(a.action)&&exact(v,["action","kind","expectedVersion","requestId","roundId"])&&typeof a.roundId==="string"&&uuid.test(a.roundId);
}
const profile=[
 ["trigger","community_round_authoring_apply","d4b660ba39696d619899df0c2186cea13ff2914e566f60cf528d56eefe4b6082"],
 ["table","community_round_authoring_audit","4218cb1f1f20d0d827460085c28bcdfe9a84d34dc571a1d3e3e9b371eaa3b98b"],
 ["index","community_round_authoring_audit_round","eca1c1517adb301eae40c20b625fedfb8a18de0b73a879ebaa060ddc03913430"],
 ["trigger","community_round_authoring_immutable_delete","78f23da4ab3b72d25b72b554aa90d95500cbb1ada0bdea2b5d69920b4457b2c9"],
 ["trigger","community_round_authoring_immutable_update","2daff8a6dae3cbcb4b83493e279dc342de382b2180d7c524ddc37f673124a754"]
] as const;
type Schema={type:string;name:string;sql:string};
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
async function schemas(env:Env){
 try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<Schema>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}
}
const schemaFence=(s:Schema[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
export const roundAuthoringReady=(env:Env,site:string,k:Kind)=>managedTenantRuntimeAllowed(env,site)&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&env.COMMUNITY_PARTICIPATION_ENABLED==="enabled"&&env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&env.CREATOR_COMMUNITY_ROUND_AUTHORING_READY==="enabled"&&(k==="game"||env.COMMUNITY_GIVEAWAYS_ENABLED==="enabled");
type Row={connectionId:string;generation:string;channelId:string;grantExpiresAt:string;roundId:string|null;title:string|null;rules:string|null;status:"draft"|"open"|"closed"|null;capacity:number|null;requiredRole:Role|null;createdAt:number|null;openedAt:number|null;closedAt:number|null;deadlineAt:number|null;waitingCount:number;entryCount:number;bound:number};
const keys=["connectionId","generation","channelId","grantExpiresAt","roundId","title","rules","status","capacity","requiredRole","createdAt","openedAt","closedAt","deadlineAt","waitingCount","entryCount","bound"] as const satisfies readonly(keyof Row)[];
function query(env:Env,site:string,k:Kind,actor:ManagedLifecycleActor,now:number,s:Schema[]){
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(s);
 return {sql:`SELECT t.id AS connectionId,g.generation AS generation,t.broadcaster_id AS channelId,t.access_token_expires_at AS grantExpiresAt,r.id AS roundId,r.title,r.rules,r.status,o.capacity,o.required_role AS requiredRole,r.created_at AS createdAt,r.opened_at AS openedAt,r.closed_at AS closedAt,r.deadline_at AS deadlineAt,
 (SELECT count(*) FROM community_entries e WHERE e.round_id=r.id AND e.status='waiting') AS waitingCount,
 (SELECT count(*) FROM community_entries e WHERE e.round_id=r.id) AS entryCount,
 CASE WHEN r.id IS NULL OR EXISTS(SELECT 1 FROM community_round_authoring_audit a WHERE a.site_id=t.site_id AND a.round_id=r.id AND a.action='create' AND a.connection_id=t.id AND a.channel_id=t.broadcaster_id AND a.channel_generation=g.generation) THEN 1 ELSE 0 END AS bound
 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 LEFT JOIN community_rounds r ON r.id=(SELECT x.id FROM community_rounds x WHERE x.site_id=t.site_id AND x.kind=? AND x.rehearsal=0 ORDER BY (x.status='open') DESC,(x.status='draft') DESC,x.created_at DESC,x.rowid DESC LIMIT 1)
 LEFT JOIN community_round_options o ON o.round_id=r.id
 WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>?
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot') AND ${f.sql} AND ${sf.sql} LIMIT 1`,args:[k,site,Math.ceil(now/1000),...f.values,...sf.args]};
}
function rowValid(r:Row,k:Kind,now:number){
 if(typeof r.connectionId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/u.test(r.connectionId)||! /^[a-f0-9]{32}$/u.test(r.generation)||! /^[1-9]\d{0,31}$/u.test(r.channelId)||!Number.isFinite(Date.parse(r.grantExpiresAt))||Date.parse(r.grantExpiresAt)<=now||!integer(r.waitingCount,0,roundLimit)||!integer(r.entryCount,r.waitingCount,roundLimit)||![0,1].includes(r.bound))return false;
 if(r.roundId===null)return r.status===null&&r.title===null&&r.rules===null&&r.capacity===null&&r.deadlineAt===null&&r.entryCount===0&&r.bound===1;
 return uuid.test(r.roundId)&&validRoundPlan(k,{title:r.title,rules:r.rules,capacity:r.capacity,requiredRole:r.requiredRole,deadlineAtMs:r.deadlineAt})&&integer(r.createdAt,0,now)&&
 (r.status==="draft"?r.openedAt===null&&r.closedAt===null&&r.entryCount===0:r.status==="open"?integer(r.openedAt,r.createdAt,now)&&r.closedAt===null:r.status==="closed"&&integer(r.closedAt,r.createdAt,now)&&(r.openedAt===null||integer(r.openedAt,r.createdAt,r.closedAt)));
}
const proof=(site:string,k:Kind,actor:ManagedLifecycleActor,r:Row)=>hash(JSON.stringify([site,k,actor.userId,actor.sessionHash,actor.host?.origin,...keys.map(x=>r[x])]));
function actions(r:Row,now:number){return {create:r.status===null||r.status==="closed",open:r.bound===1&&r.status==="draft"&&r.deadlineAt!==null&&r.deadlineAt>now,close:r.bound===1&&r.status==="open",cancel:r.bound===1&&r.status==="draft"};}
async function current(env:Env,site:string,k:Kind,actor:ManagedLifecycleActor,now:number,s:Schema[]){const q=query(env,site,k,actor,now,s),r=await env.DB.prepare(q.sql).bind(...q.args).first<Row>();return r&&rowValid(r,k,now)?r:null;}
export async function readRoundAuthoring(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!roundAuthoringReady(env,site,"game")&&!roundAuthoringReady(env,site,"giveaway"))return {code:"disabled"};
 if(!actor.host||!actor.userId||!actor.sessionHash||!integer(now,0,Number.MAX_SAFE_INTEGER-retentionMs))return {code:"authorization_changed"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const rounds=[];for(const k of ["game","giveaway"] as const){if(!roundAuthoringReady(env,site,k))continue;const r=await current(env,site,k,actor,now,s);if(!r)continue;rounds.push({kind:k,version:await proof(site,k,actor,r),roundId:r.roundId,title:r.title,rules:r.rules,status:r.status,capacity:r.capacity,requiredRole:r.requiredRole,deadlineAtMs:r.deadlineAt,waitingCount:r.waitingCount,entryCount:r.entryCount,bindingCurrent:r.bound===1,actions:actions(r,now)});}return {code:"ok",rounds};}catch{return {code:"storage_unavailable"};}
}
export async function mutateRoundAuthoring(env:Env,site:string,actor:ManagedLifecycleActor,a:RoundAuthoringAction,now=Date.now()){
 if(!validRoundAction(a)||!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!integer(now,0,Number.MAX_SAFE_INTEGER-retentionMs))return {code:"invalid"};
 if(!roundAuthoringReady(env,site,a.kind))return {code:"disabled"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const r=await current(env,site,a.kind,actor,now,s);if(!r||await proof(site,a.kind,actor,r)!==a.expectedVersion||!actions(r,now)[a.action])return {code:"conflict"};
 const p=a.action==="create"?a.plan:{title:r.title,rules:r.rules,capacity:r.capacity,requiredRole:r.requiredRole,deadlineAtMs:r.deadlineAt};if(!validRoundPlan(a.kind,p)||a.action==="create"&&(p.deadlineAtMs<=now||p.deadlineAtMs>now+retentionMs)||a.action!=="create"&&a.roundId!==r.roundId)return {code:"invalid"};
 const id=a.action==="create"?crypto.randomUUID():a.roundId,effect=crypto.randomUUID(),commit=Date.now();if(commit<now||!integer(commit,0,Number.MAX_SAFE_INTEGER-retentionMs)||!actions(r,commit)[a.action]||a.action==="create"&&p.deadlineAtMs<=commit||!roundAuthoringReady(env,site,a.kind))return {code:"conflict"};
 const q=query(env,site,a.kind,actor,commit,s),row=await env.DB.prepare(`INSERT INTO community_round_authoring_audit(site_id,request_id,effect_id,round_id,actor_id,connection_id,channel_id,channel_generation,action,kind,title,rules,capacity,required_role,deadline_at,snapshot_hash,recorded_at)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM (${q.sql}) q WHERE ${keys.map(x=>"q."+x+" IS ?").join(" AND ")}) AND (SELECT count(*) FROM community_round_authoring_audit WHERE site_id=? AND recorded_at>=?)<10 AND (SELECT count(*) FROM community_round_authoring_audit WHERE site_id=? AND recorded_at>=?)<100
 ON CONFLICT DO NOTHING RETURNING round_id`).bind(site,a.requestId,effect,id,actor.userId,r.connectionId,r.channelId,r.generation,a.action,a.kind,p.title,p.rules,p.capacity,p.requiredRole,p.deadlineAtMs,a.expectedVersion,commit,...q.args,...keys.map(x=>r[x]),site,commit-60000,site,commit-86400000).first<{round_id:string}>();
 return row?.round_id===id?{code:"ok",roundId:id,action:a.action}:{code:"conflict"};}catch{return {code:"storage_unavailable"};}
}
