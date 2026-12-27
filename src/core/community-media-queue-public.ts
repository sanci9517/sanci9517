/** Explicit bounded public *metadata* consent, never audio/video or identity. */
import type {Env} from "../types/env";
import {mediaPriorityReady,readMediaPriority,readMediaPrioritySchemas} from "./community-media-queue-priority";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {requestHostSiteBinding} from "./site-domain";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
type Selected={requestId:string;catalogVersion:number;version:number};
function validSelected(v:unknown):v is Selected[]{return Array.isArray(v)&&v.length>=1&&v.length<=5&&v.every(x=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).sort().join(",")==="catalogVersion,requestId,version"&&typeof x.requestId==="string"&&uuid.test(x.requestId)&&int(x.catalogVersion,1,100)&&int(x.version,0,100))&&new Set(v.map(x=>x.requestId)).size===v.length;}
export type MediaQueuePublicAction={action:"publish";expectedVersion:number;requestNonce:string;selected:Selected[];metadataConfirmed:true}|{action:"revoke";expectedVersion:number;requestNonce:string};
export function validMediaQueuePublicAction(v:unknown):v is MediaQueuePublicAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as MediaQueuePublicAction;if(typeof a.requestNonce!=="string"||!uuid.test(a.requestNonce)||!int(a.expectedVersion,0,999))return false;
 const k=Object.keys(v).sort().join(",");return a.action==="publish"?k==="action,expectedVersion,metadataConfirmed,requestNonce,selected"&&a.metadataConfirmed===true&&validSelected(a.selected):a.action==="revoke"&&k==="action,expectedVersion,requestNonce"&&a.expectedVersion>0;
}
export const mediaQueuePublicReady=(env:Env,site:string)=>mediaPriorityReady(env,site)&&env.CREATOR_MEDIA_QUEUE_PUBLIC_READY==="enabled";
const profile=[
 ["index","community_media_queue_public_global_time","bd33c718d07dbf4c3b24309995b19a44156ffdfed630533aa2a8202cebea0331"],
 ["table","community_media_queue_public_grants","ea887cc6b2b75b2aaea5850e2811f5946a689f0d062314d6b6833a32f2aa3721"],
 ["trigger","community_media_queue_public_guard","8a25a6e64a350a1c33a28ca6d24472d292a5d7ecc76d81df7115b02ff85b889b"],
 ["trigger","community_media_queue_public_immutable_delete","5f25ac99b6a4ffc7b341f7e8263ddd545f72a085cc6910ba6e8fb2e2947555cf"],
 ["trigger","community_media_queue_public_immutable_update","cbfbba0aba037c4fde283c9bc608d8d3ff8a8438c86f45fd5084d7cb480b1387"],
 ["index","community_media_queue_public_site_time","b8831f636d048682950760369f738381e469bd89a4a4c2f84793ca8df96b4dd4"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
async function schemas(env:Env){try{const base=await readMediaPrioritySchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
type Grant={version:number;state:"visible"|"revoked";selected_json:string;actor_id:string;actor_session_hash:string;actor_origin:string;recorded_at_ms:number;expires_at_ms:number};
const cols="version,state,selected_json,actor_id,actor_session_hash,actor_origin,recorded_at_ms,expires_at_ms";
const latest="g.version=(SELECT max(x.version) FROM community_media_queue_public_grants x WHERE x.site_id=g.site_id)";
function parse(g:Grant|null){if(!g||!int(g.version,1,1000)||!["visible","revoked"].includes(g.state)||typeof g.actor_id!=="string"||typeof g.actor_session_hash!=="string"||typeof g.actor_origin!=="string"||!int(g.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)||!int(g.expires_at_ms,0,Number.MAX_SAFE_INTEGER))return null;try{const q=JSON.parse(g.selected_json);return validSelected(q)?q:null;}catch{return null;}}
async function readGrant(env:Env,site:string,s:QuizSchemaObject[],now:number,a?:ManagedLifecycleActor){const sf=sfence(s),f=a?managedLifecycleRequestFence(env,site,a,now):{sql:"1",values:[] as string[]};return env.DB.prepare("SELECT "+cols+" FROM community_media_queue_public_grants g WHERE g.site_id=? AND "+latest+" AND "+f.sql+" AND "+sf.sql).bind(site,...f.values,...sf.args).first<Grant>();}
const grantView=(g:Grant|null,selected:Selected[]|null,now:number)=>g&&selected?{version:g.version,state:g.state,selected,expiresAtMs:g.expires_at_ms,expired:g.expires_at_ms<=now}:null;
async function exactSelected(env:Env,site:string,a:ManagedLifecycleActor,selected:Selected[],now:number,g?:Grant){const q=await readMediaPriority(env,site,a,now,g?{version:g.version,selectedJSON:g.selected_json,expiresAtMs:g.expires_at_ms}:undefined);if(q.code!=="ok"||!q.queue)return null;const rows=q.queue.filter((x):x is NonNullable<typeof x>=>!!x&&selected.some(s=>s.requestId===x.requestId&&s.catalogVersion===x.catalogVersion&&s.version===x.version));if(rows.length!==selected.length)return null;return rows;}
export async function readMediaQueuePublicAdmin(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!mediaQueuePublicReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const old=await readGrant(env,site,s,now,a),selected=parse(old);if(old&&!selected)return {code:"storage_unavailable"};const q=await readMediaPriority(env,site,a,now);if(q.code!=="ok"||!q.queue)return {code:"storage_unavailable"};return {code:"ok",grant:grantView(old,selected,now),queue:q.queue};}catch{return {code:"storage_unavailable"};}
}
export async function mutateMediaQueuePublic(env:Env,site:string,a:ManagedLifecycleActor,action:MediaQueuePublicAction,now=Date.now()){
 if(!mediaQueuePublicReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||a.userId.length>128||!a.sessionHash||a.sessionHash.length>128||!validMediaQueuePublicAction(action))return {code:"invalid"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const old=await readGrant(env,site,s,now,a),previous=parse(old);if(old&&!previous||(old?.version??0)!==action.expectedVersion)return {code:"conflict"};let selected:Selected[],expiry:number,state:Grant["state"];
 if(action.action==="publish"){const rows=await exactSelected(env,site,a,action.selected,now);if(!rows)return {code:"conflict"};selected=rows.map(({requestId,catalogVersion,version})=>({requestId,catalogVersion,version}));now=Math.max(now,Date.now());expiry=now+900000;state="visible";}
 else{if(!old||!previous||old.state!=="visible")return {code:"conflict"};selected=previous;expiry=old.expires_at_ms;state="revoked";}
 const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);const row=await env.DB.prepare(`INSERT INTO community_media_queue_public_grants(site_id,version,state,selected_json,actor_id,actor_session_hash,actor_origin,request_nonce,recorded_at_ms,expires_at_ms) SELECT ?,?+1,?,?,?,?,?,?,?,? WHERE coalesce((SELECT max(version) FROM community_media_queue_public_grants WHERE site_id=?),0)=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(site,action.expectedVersion,state,JSON.stringify(selected),a.userId,a.sessionHash,a.host.origin,action.requestNonce,now,expiry,site,action.expectedVersion,...f.values,...sf.args).first<Grant>();const p=parse(row);if(!row||!p||row.version!==action.expectedVersion+1)return {code:"conflict"};return {code:"ok",grant:grantView(row,p,now)};
 }catch{return {code:"storage_unavailable"};}
}
/** Caller must independently fence the public host/slug. Only titles and
 * expiration leave this helper. Original actor permission remains required. */
export async function readMediaQueuePublicMetadata(env:Env,site:string,now=Date.now()){
 if(!mediaQueuePublicReady(env,site))return null;
 try{const s=await schemas(env);if(!s)return null;const g=await readGrant(env,site,s,now),selected=parse(g);if(!g||!selected||g.state!=="visible"||g.recorded_at_ms>now||g.expires_at_ms<=now||g.expires_at_ms!==g.recorded_at_ms+900000)return null;
 const u=new URL(g.actor_origin);if(u.protocol!=="https:"||u.origin!==g.actor_origin)return null;const h=requestHostSiteBinding(new Request(u),env);if(!h||h.siteId!==site)return null;
 const a:ManagedLifecycleActor={userId:g.actor_id,sessionHash:g.actor_session_hash,host:{...h,origin:u.origin}};const rows=await exactSelected(env,site,a,selected,now,g);if(!rows)return null;
 const finalNow=Math.max(now,Date.now()),fresh=await readGrant(env,site,s,finalNow,a);if(!fresh||fresh.version!==g.version||fresh.state!==g.state||fresh.selected_json!==g.selected_json||fresh.expires_at_ms<=finalNow||rows.some(r=>r.expiresAtMs<=finalNow))return null;
 return {titles:rows.map(r=>r.title),validForMs:Math.min(15000,fresh.expires_at_ms-finalNow,...rows.map(r=>r.expiresAtMs-finalNow))};
 }catch{return null;}
}
