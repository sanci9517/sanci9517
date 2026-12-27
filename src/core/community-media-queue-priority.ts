/** Bounded private ordering only. No play, public metadata, points or sends. */
import type {Env} from "../types/env";
import {mediaReviewReady,readMediaReviewSchemas} from "./community-media-request-review";
import {mediaCatalogueEligibility} from "./community-media-request-catalog";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
export type MediaPriorityAction={requestId:string;catalogVersion:number;expectedVersion:number;priority:number;requestNonce:string};
export function validMediaPriorityAction(v:unknown):v is MediaPriorityAction{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).sort().join(",")!=="catalogVersion,expectedVersion,priority,requestId,requestNonce")return false;const a=v as MediaPriorityAction;
 return typeof a.requestId==="string"&&uuid.test(a.requestId)&&typeof a.requestNonce==="string"&&uuid.test(a.requestNonce)&&int(a.catalogVersion,1,100)&&int(a.expectedVersion,0,99)&&int(a.priority,-10,10);
}
export const mediaPriorityReady=(env:Env,site:string)=>mediaReviewReady(env,site)&&env.CREATOR_MEDIA_QUEUE_PRIORITY_READY==="enabled";
const profile=[
 ["index","community_media_priority_global_time","3a7169c4ff04b324a6b791d43ebe19dfdc2d0bb99f94d1811ceb13ac2bda2db7"],
 ["trigger","community_media_priority_guard","6428a338cbbf2bb61c8bc08ab125d2b1c11801cc762eccd2d2fa0829f664da37"],
 ["trigger","community_media_priority_immutable_delete","4e9df4b632244472af9c66499a6e0dbe8c1e3f6dcb469d84b222f168b0361646"],
 ["trigger","community_media_priority_immutable_update","1724214a6bd388656b8ea359972423da9a7e0ab156572c15ba160818568f707d"],
 ["index","community_media_priority_site_time","924b05088e179ad6968e932b4de9d4f1e290cb2bbf8cf06043e90a3a0b3c44b6"],
 ["table","community_media_queue_priorities","20bb837a616861fe63310fd764447cdd2d4c6ea4957e223a07511e870df7a9ba"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readMediaPrioritySchemas(env:Env){
 try{const base=await readMediaReviewSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
const baseQuery=`SELECT r.request_id,c.title,r.catalog_version,r.recorded_at_ms,r.expires_at_ms,coalesce(p.version,0) AS priority_version,coalesce(p.priority,0) AS priority
 FROM community_media_requests r JOIN community_media_request_catalog c ON c.site_id=r.site_id AND c.asset_id=r.asset_id AND c.version=r.catalog_version JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id JOIN community_media_request_reviews v ON v.site_id=r.site_id AND v.request_id=r.request_id AND v.version=(SELECT max(x.version) FROM community_media_request_reviews x WHERE x.site_id=v.site_id AND x.request_id=v.request_id) LEFT JOIN community_media_queue_priorities p ON p.site_id=r.site_id AND p.request_id=r.request_id AND p.version=(SELECT max(y.version) FROM community_media_queue_priorities y WHERE y.site_id=p.site_id AND y.request_id=p.request_id)
 WHERE r.site_id=? AND r.expires_at_ms>? AND r.recorded_at_ms<=? AND v.state='approved' AND v.version=1 AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND ${mediaCatalogueEligibility} AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes AND EXISTS(SELECT 1 FROM site_twitch_connections t WHERE t.site_id=r.site_id AND t.broadcaster_id=r.channel_id AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))`;
const params=(site:string,now:number)=>[site,now,now,new Date(now).toISOString().slice(0,10),Math.ceil(now/1000)];
type Row={request_id:string;title:string;catalog_version:number;recorded_at_ms:number;expires_at_ms:number;priority_version:number;priority:number};
function view(r:Row,now:number){return uuid.test(r.request_id)&&typeof r.title==="string"&&[...r.title].length>=1&&[...r.title].length<=80&&int(r.catalog_version,1,100)&&int(r.recorded_at_ms,0,now)&&r.expires_at_ms===r.recorded_at_ms+3600000&&r.expires_at_ms>now&&int(r.priority_version,0,100)&&int(r.priority,-10,10)?{requestId:r.request_id,title:r.title,catalogVersion:r.catalog_version,recordedAtMs:r.recorded_at_ms,expiresAtMs:r.expires_at_ms,version:r.priority_version,priority:r.priority}:null;}
export async function readMediaPriority(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now(),publicGrant?:{version:number;selectedJSON:string;expiresAtMs:number}){
 if(!mediaPriorityReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await readMediaPrioritySchemas(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);
 const consent=publicGrant?" AND EXISTS(SELECT 1 FROM community_media_queue_public_grants g WHERE g.site_id=r.site_id AND g.version=? AND g.selected_json=? AND g.expires_at_ms=? AND g.expires_at_ms>? AND g.state='visible' AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.version=(SELECT max(x.version) FROM community_media_queue_public_grants x WHERE x.site_id=g.site_id))":"";
 const q=await env.DB.prepare(baseQuery+` AND ${f.sql} AND ${sf.sql}${consent} ORDER BY priority DESC,r.recorded_at_ms,r.request_id LIMIT 51`).bind(...params(site,now),...f.values,...sf.args,...(publicGrant?[publicGrant.version,publicGrant.selectedJSON,publicGrant.expiresAtMs,now,a.userId,a.sessionHash,a.host.origin]:[])).all<Row>();const rows=q.results.map(r=>view(r,now));if(rows.length>50||rows.some(r=>!r))return {code:"storage_unavailable"};return {code:"ok",queue:rows};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateMediaPriority(env:Env,site:string,a:ManagedLifecycleActor,action:MediaPriorityAction,now=Date.now()){
 if(!mediaPriorityReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||a.userId.length>128||!a.sessionHash||!validMediaPriorityAction(action))return {code:"invalid"};
 try{const s=await readMediaPrioritySchemas(env);if(!s)return {code:"schema_unavailable"};now=Math.max(now,Date.now());const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);
 const q=await env.DB.prepare(`INSERT INTO community_media_queue_priorities(site_id,request_id,version,priority,actor_id,request_nonce,recorded_at_ms) SELECT ?,q.request_id,q.priority_version+1,?,?,?,? FROM (${baseQuery} AND ${f.sql} AND ${sf.sql}) q WHERE q.request_id=? AND q.catalog_version=? AND q.priority_version=? AND q.priority<>? ON CONFLICT DO NOTHING RETURNING request_id,version,priority`).bind(site,action.priority,a.userId,action.requestNonce,now,...params(site,now),...f.values,...sf.args,action.requestId,action.catalogVersion,action.expectedVersion,action.priority).first<{request_id:string;version:number;priority:number}>();
 if(!q||q.request_id!==action.requestId||q.version!==action.expectedVersion+1||q.priority!==action.priority)return {code:"conflict"};return {code:"ok",requestId:q.request_id,version:q.version,priority:q.priority};
 }catch{return {code:"storage_unavailable"};}
}
