/** Creator point-drop planning only. A draft cannot launch a session or change
 * a point balance; later signed claim runtime is separately reviewed. */
import type {Env} from "../types/env";
import {isSiteId} from "./site-context";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(a:unknown,keys:string[])=>!!a&&typeof a==="object"&&!Array.isArray(a)&&Object.keys(a).length===keys.length&&Object.keys(a).every(k=>keys.includes(k));
export type DropPlan={title:string;claimTrigger:string;amount:number;durationSeconds:number;maxClaims:number;audience:"viewer"|"subscriber";scheduledAtMs:number|null};
export type DropAction={operation:"create"|"update"|"cancel";dropId:string;expectedRevision:number;requestId:string;plan?:DropPlan};
export type DropRow=DropPlan&{dropId:string;revision:number;state:"draft"|"cancelled";updatedAtMs:number;bindingCurrent:boolean};
type Result={code:"ok";sampledAt:number;drafts:DropRow[]}|{code:"ok";draft:DropRow}|{code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
const profile=[
 ["trigger","community_point_drop_draft_create_guard","96cd82b7b4bc5eb152ecdceaf55faf41026aa8170ccef2fe240987bfd693841b"],
 ["trigger","community_point_drop_draft_insert_quota","9468f75fd729054129bcf11a109e9fde628cded1d6ca08934588a7656fa358bf"],
 ["table","community_point_drop_draft_quota","b8117d8373c25041586e3c9a5cfcbf06726320a18554fe3702026b131c5a9e77"],
 ["trigger","community_point_drop_draft_update_guard","0fc9f7b576351c3ec2983d708b35474632a843574040e3cc21670174963844df"],
 ["trigger","community_point_drop_draft_update_quota","394dd997ed87a5e1a9f94efd95f4cec7e8aa2ffa27171bec2218dcb40d721bfe"],
 ["table","community_point_drop_drafts","2aad37081764c363fde8396902181f88a419bc63b71a30ad548c1bee73a691de"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export function validDropPlan(v:unknown,now?:number):v is DropPlan{
 const p=v as DropPlan;
 return exact(v,["title","claimTrigger","amount","durationSeconds","maxClaims","audience","scheduledAtMs"])&&typeof p.title==="string"&&p.title.length<=128&&[...p.title].length>=1&&[...p.title].length<=64&&p.title===p.title.trim().normalize("NFC")&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(p.title)&&!p.title.includes("{{")&&!p.title.includes("}}")&&
 typeof p.claimTrigger==="string"&&/^[a-z][a-z0-9_-]{1,23}$/u.test(p.claimTrigger)&&integer(p.amount,1,100)&&integer(p.durationSeconds,60,600)&&integer(p.maxClaims,1,100)&&["viewer","subscriber"].includes(p.audience)&&
 (p.scheduledAtMs===null||integer(p.scheduledAtMs,0,Number.MAX_SAFE_INTEGER)&&p.scheduledAtMs%60000===0&&(now===undefined||p.scheduledAtMs>=now-30000&&p.scheduledAtMs<=now+604800000));
}
export function validDropAction(v:unknown,now=Date.now()):v is DropAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const a=v as DropAction,hasPlan=a.operation==="create"||a.operation==="update";
 return ["create","update","cancel"].includes(a.operation)&&exact(v,["operation","dropId","expectedRevision","requestId",...(hasPlan?["plan"]:[])])&&typeof a.dropId==="string"&&UUID.test(a.dropId)&&typeof a.requestId==="string"&&UUID.test(a.requestId)&&integer(a.expectedRevision,a.operation==="create"?0:1,a.operation==="create"?0:2147483646)&&(hasPlan?validDropPlan(a.plan,now):a.plan===undefined);
}
export function pointDropDraftCapability(env:Env,siteId:string){return isSiteId(siteId)&&managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_POINT_DROP_DRAFT_READY==="enabled";}
async function schemaReady(env:Env){try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<{type:string;name:string;sql:string}>();if(r.results.length!==profile.length)return false;
 for(let i=0;i<profile.length;i++){const p=profile[i],x=r.results[i];if(x.type!==p[0]||x.name!==p[1]||typeof x.sql!=="string"||await hash(x.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return false;}return true;}catch{return false;}}
type Raw={drop_id:string;revision:number;title:string;claim_trigger:string;amount:number;duration_seconds:number;max_claims:number;audience:DropPlan["audience"];scheduled_at_ms:number|null;state:DropRow["state"];updated_at_ms:number;bound?:number};
const columns="drop_id,revision,title,claim_trigger,amount,duration_seconds,max_claims,audience,scheduled_at_ms,state,updated_at_ms";
const project=(r:Raw):DropRow=>({dropId:r.drop_id,revision:r.revision,title:r.title,claimTrigger:r.claim_trigger,amount:r.amount,durationSeconds:r.duration_seconds,maxClaims:r.max_claims,audience:r.audience,scheduledAtMs:r.scheduled_at_ms,state:r.state,updatedAtMs:r.updated_at_ms,bindingCurrent:r.bound===1});
const validRow=(r:Raw)=>typeof r.drop_id==="string"&&UUID.test(r.drop_id)&&integer(r.revision,1,2147483647)&&integer(r.updated_at_ms,0,Number.MAX_SAFE_INTEGER)&&["draft","cancelled"].includes(r.state)&&validDropPlan({title:r.title,claimTrigger:r.claim_trigger,amount:r.amount,durationSeconds:r.duration_seconds,maxClaims:r.max_claims,audience:r.audience,scheduledAtMs:r.scheduled_at_ms},r.state==="draft"?r.updated_at_ms:undefined)&&[0,1].includes(r.bound??-1)&&(r.state!=="cancelled"||r.revision>=2)&&(r.scheduled_at_ms===null||r.scheduled_at_ms<=r.updated_at_ms+604800000);
const channelFence="EXISTS(SELECT 1 FROM site_twitch_connections t WHERE t.site_id=community_point_drop_drafts.site_id AND t.status='connected' AND t.id=community_point_drop_drafts.channel_connection_id AND t.broadcaster_id=community_point_drop_drafts.broadcaster_id)";
export async function readPointDropDrafts(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Result>{
 if(!pointDropDraftCapability(env,siteId))return {code:"disabled"};
 if(!actor||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};if(!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,siteId,actor,now);
 const result=await env.DB.prepare("SELECT "+columns+","+channelFence+" AS bound FROM community_point_drop_drafts WHERE site_id=? AND "+f.sql+" ORDER BY updated_at_ms DESC,drop_id LIMIT 201").bind(siteId,...f.values).all<Raw>();
 const rows=result.results;if(rows.length>200||new Set(rows.map(r=>r.drop_id)).size!==rows.length||!rows.every((r,i)=>{const prev=rows[i-1];return validRow(r)&&r.updated_at_ms<=now&&(!prev||prev.updated_at_ms>r.updated_at_ms||prev.updated_at_ms===r.updated_at_ms&&prev.drop_id<r.drop_id);}))return {code:"storage_unavailable"};return {code:"ok",sampledAt:now,drafts:rows.map(project)};
 }catch{return {code:"storage_unavailable"};}
}
async function available(env:Env,siteId:string,actor:ManagedLifecycleActor,now:number):Promise<boolean|null>{
 const f=managedLifecycleRequestFence(env,siteId,actor,now),s="site:"+siteId,m=Math.floor(now/60000),d=Math.floor(now/86400000);
 const r=await env.DB.prepare("SELECT (COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id=? AND bucket_kind='minute' AND bucket=?),0)<10 AND COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id=? AND bucket_kind='day' AND bucket=?),0)<100 AND COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=?),0)<5000) AS allowed WHERE "+f.sql).bind(s,m,s,d,d,...f.values).first<{allowed:number}>();return r?r.allowed===1:null;
}
export async function mutatePointDropDraft(env:Env,siteId:string,actor:ManagedLifecycleActor,a:DropAction,now=Date.now()):Promise<Result>{
 if(!pointDropDraftCapability(env,siteId))return {code:"disabled"};
 if(!actor||!actor.userId||!actor.sessionHash||actor.userId.length>128||!validDropAction(a,now))return {code:"invalid"};
 try{if(!await schemaReady(env))return {code:"schema_unavailable"};const cap=await available(env,siteId,actor,now);if(cap===null)return {code:"authorization_changed"};if(!cap)return {code:"limit_reached"};const f=managedLifecycleRequestFence(env,siteId,actor,now),p=a.plan;
 let result:Raw|null;
 if(a.operation==="create"&&p){
  result=await env.DB.prepare("INSERT INTO community_point_drop_drafts(site_id,drop_id,revision,channel_connection_id,broadcaster_id,title,claim_trigger,amount,duration_seconds,max_claims,audience,scheduled_at_ms,state,last_request_id,actor_id,operation,created_at_ms,updated_at_ms) SELECT ?,?,1,t.id,t.broadcaster_id,?,?,?,?,?,?,?,'draft',?,?,'create',?,? FROM site_twitch_connections t WHERE t.site_id=? AND t.status='connected' AND "+f.sql+" AND NOT EXISTS(SELECT 1 FROM community_point_drop_drafts WHERE site_id=? AND drop_id=?) AND (SELECT count(*) FROM community_point_drop_drafts WHERE site_id=?)<200 ON CONFLICT DO NOTHING RETURNING "+columns+",1 AS bound").bind(siteId,a.dropId,p.title,p.claimTrigger,p.amount,p.durationSeconds,p.maxClaims,p.audience,p.scheduledAtMs,a.requestId,actor.userId,now,now,siteId,...f.values,siteId,a.dropId,siteId).first<Raw>();
 }else if(a.operation==="update"&&p){
  result=await env.DB.prepare("UPDATE community_point_drop_drafts SET revision=revision+1,title=?,claim_trigger=?,amount=?,duration_seconds=?,max_claims=?,audience=?,scheduled_at_ms=?,last_request_id=?,actor_id=?,operation='update',updated_at_ms=? WHERE site_id=? AND drop_id=? AND revision=? AND state='draft' AND updated_at_ms<=? AND "+channelFence+" AND "+f.sql+" RETURNING "+columns+",1 AS bound").bind(p.title,p.claimTrigger,p.amount,p.durationSeconds,p.maxClaims,p.audience,p.scheduledAtMs,a.requestId,actor.userId,now,siteId,a.dropId,a.expectedRevision,now,...f.values).first<Raw>();
 }else if(a.operation==="cancel"){
  result=await env.DB.prepare("UPDATE community_point_drop_drafts SET revision=revision+1,state='cancelled',last_request_id=?,actor_id=?,operation='cancel',updated_at_ms=? WHERE site_id=? AND drop_id=? AND revision=? AND state='draft' AND updated_at_ms<=? AND "+f.sql+" RETURNING "+columns+","+channelFence+" AS bound").bind(a.requestId,actor.userId,now,siteId,a.dropId,a.expectedRevision,now,...f.values).first<Raw>();
 }else return {code:"invalid"};
 if(!result)return {code:"conflict"};if(!validRow(result))return {code:"storage_unavailable"};return {code:"ok",draft:project(result)};
 }catch{try{if(await available(env,siteId,actor,now)===false)return {code:"limit_reached"};}catch{}return {code:"storage_unavailable"};}
}
