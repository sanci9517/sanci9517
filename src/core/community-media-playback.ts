/** Private preparation grant. No content is fetched; only exact owned R2 HEAD.
 * Serving or actual playback are separately gated capabilities. */
import type {Env} from "../types/env";
import {mediaReviewReady,readMediaReviewSchemas,readMediaReviews} from "./community-media-request-review";
import {mediaCatalogueEligibility,mediaFields,validOwnMedia,mediaRightsHash,type Media} from "./community-media-request-catalog";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u,etag=/^[a-fA-F0-9-]{1,128}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export type MediaPlaybackAction={action:"prepare";requestId:string;expectedVersion:number;requestNonce:string;rightsConfirmed:true}|{action:"revoke";requestId:string;expectedVersion:number;requestNonce:string};
export function validMediaPlaybackAction(v:unknown):v is MediaPlaybackAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as MediaPlaybackAction;if(typeof a.requestId!=="string"||!uuid.test(a.requestId)||typeof a.requestNonce!=="string"||!uuid.test(a.requestNonce)||!integer(a.expectedVersion,0,999))return false;
 const k=Object.keys(v).sort().join(",");return a.action==="prepare"?k==="action,expectedVersion,requestId,requestNonce,rightsConfirmed"&&a.rightsConfirmed===true:a.action==="revoke"&&k==="action,expectedVersion,requestId,requestNonce"&&a.expectedVersion>0;
}
export const mediaPlaybackReady=(env:Env,site:string)=>mediaReviewReady(env,site)&&env.CREATOR_MEDIA_PLAYBACK_GRANT_READY==="enabled";
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export const privatePlaybackContextHash=(site:string,a:ManagedLifecycleActor)=>hashText(JSON.stringify(["creator-private-playback-v1",site,a.userId,a.sessionHash,a.host?.origin]));
const profile=[
 ["index","community_media_playback_global_time","5188be96d2a1fb4525813c13c7896ec8605a7fc66bd8cc0fcbb00e4792d81275"],
 ["table","community_media_playback_grants","e4a7dbb5d5eb2c16beab88320a80f1793d95a9c5133cf331c111a72adae66602"],
 ["trigger","community_media_playback_guard","3ba9fefb9b1c484a338770e9238ea98ddb712dbc6e80ffb69afae3ce7a5c21a1"],
 ["trigger","community_media_playback_immutable_delete","78dd6d842542a9d7158c17af4fa2296418b1eee62c5cfb98b86e53533890f77c"],
 ["trigger","community_media_playback_immutable_update","0082e41be513756268b158d87d8f00b954f5001a8bf5954652e7d61ab08c41c1"],
 ["index","community_media_playback_site_time","e1ba093a189d465d3ff1c6025f3f8655cc50b309b5b9d1e91cd523d0b8345848"]
] as const;
export async function readMediaPlaybackSchemas(env:Env){
 try{const base=await readMediaReviewSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
const day=(now:number)=>new Date(now).toISOString().slice(0,10);
type Asset=Media&{catalog_version:number;object_etag:string;rights_hash:string;expires_at_ms:number;request_id:string;title:string;review_version:number};
function assetQuery(env:Env,site:string,actor:ManagedLifecycleActor,id:string,now:number,s:QuizSchemaObject[]){
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=sfence(s);
 return {sql:`SELECT ${mediaFields},c.version AS catalog_version,c.object_etag,c.rights_hash,r.expires_at_ms,r.request_id,c.title,v.version AS review_version FROM community_media_requests r JOIN community_media_request_reviews v ON v.site_id=r.site_id AND v.request_id=r.request_id AND v.version=1 AND v.state='approved' JOIN community_media_request_catalog c ON c.site_id=r.site_id AND c.asset_id=r.asset_id AND c.version=r.catalog_version JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id WHERE r.site_id=? AND r.request_id=? AND r.expires_at_ms>? AND r.recorded_at_ms<=? AND v.version=(SELECT max(x.version) FROM community_media_request_reviews x WHERE x.site_id=r.site_id AND x.request_id=r.request_id) AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND ${mediaCatalogueEligibility} AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes AND EXISTS(SELECT 1 FROM site_twitch_connections t WHERE t.site_id=r.site_id AND t.broadcaster_id=r.channel_id AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')) AND ${f.sql} AND ${sf.sql}`,args:[site,id,now,now,day(now),Math.ceil(now/1000),...f.values,...sf.args]};
}
type Grant={version:number;state:"prepared"|"revoked";request_id:string;review_version:number;asset_id:string;catalog_version:number;actor_context_hash:string;object_key:string;object_etag:string;mime_type:string;size_bytes:number;rights_hash:string;recorded_at_ms:number;expires_at_ms:number};
const cols="version,state,request_id,review_version,asset_id,catalog_version,actor_context_hash,object_key,object_etag,mime_type,size_bytes,rights_hash,recorded_at_ms,expires_at_ms";
const latest="g.version=(SELECT max(x.version) FROM community_media_playback_grants x WHERE x.site_id=g.site_id)";
async function currentGrant(env:Env,site:string,actor:ManagedLifecycleActor,now:number,s:QuizSchemaObject[]){const f=managedLifecycleRequestFence(env,site,actor,now),sf=sfence(s);return env.DB.prepare("SELECT "+cols+" FROM community_media_playback_grants g WHERE g.site_id=? AND "+latest+" AND "+f.sql+" AND "+sf.sql).bind(site,...f.values,...sf.args).first<Grant>();}
function validGrant(g:Grant){return integer(g.version,1,1000)&&["prepared","revoked"].includes(g.state)&&uuid.test(g.request_id)&&uuid.test(g.asset_id)&&g.review_version===1&&integer(g.catalog_version,1,100)&&hex.test(g.actor_context_hash)&&etag.test(g.object_etag)&&hex.test(g.rights_hash)&&integer(g.size_bytes,1,52428800)&&integer(g.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)&&integer(g.expires_at_ms,0,Number.MAX_SAFE_INTEGER);}
async function matchingAsset(env:Env,site:string,actor:ManagedLifecycleActor,g:Grant,now:number,s:QuizSchemaObject[]){
 if(!validGrant(g)||g.state!=="prepared"||g.expires_at_ms<=now||g.actor_context_hash!==await privatePlaybackContextHash(site,actor))return null;
 const q=assetQuery(env,site,actor,g.request_id,now,s),m=await env.DB.prepare(q.sql).bind(...q.args).first<Asset>();
 if(!m||!validOwnMedia(m,site,now)||m.asset_id!==g.asset_id||m.catalog_version!==g.catalog_version||m.object_key!==g.object_key||m.object_etag!==g.object_etag||m.mime_type!==g.mime_type||m.size_bytes!==g.size_bytes||m.rights_hash!==g.rights_hash||await mediaRightsHash(m)!==g.rights_hash)return null;return m;
}
function project(g:Grant|null,canLoad:boolean){return g?{version:g.version,state:g.state,requestId:g.request_id,expiresAtMs:g.expires_at_ms,mediaKind:g.mime_type==="video/webm"?"video":"audio",canLoad}:null;}
export async function readMediaPlayback(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!mediaPlaybackReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};
 try{const s=await readMediaPlaybackSchemas(env);if(!s)return {code:"schema_unavailable"};const g=await currentGrant(env,site,actor,now,s);if(g&&!validGrant(g))return {code:"storage_unavailable"};
 const m=g?await matchingAsset(env,site,actor,g,now,s):null;const data=await readMediaReviews(env,site,actor,now);if(data.code!=="ok"||!Array.isArray(data.requests))return {code:"storage_unavailable"};
 return {code:"ok",grant:project(g,!!m),requests:data.requests.filter(r=>r?.state==="approved"&&!r.expired&&r.metadataCurrent).map(r=>({requestId:r!.requestId,title:r!.title,expiresAtMs:r!.expiresAtMs}))};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateMediaPlayback(env:Env,site:string,actor:ManagedLifecycleActor,a:MediaPlaybackAction,now=Date.now()){
 if(!mediaPlaybackReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validMediaPlaybackAction(a)||!integer(now,0,Number.MAX_SAFE_INTEGER-600000))return {code:"invalid"};
 try{const s=await readMediaPlaybackSchemas(env);if(!s)return {code:"schema_unavailable"};const old=await currentGrant(env,site,actor,now,s);if(old&&!validGrant(old)||(old?.version??0)!==a.expectedVersion)return {code:"conflict"};
 const context=await privatePlaybackContextHash(site,actor);let row:Grant|null;const sf=sfence(s);
 if(a.action==="prepare"){
 if(old?.state==="prepared"&&old.expires_at_ms>now)return {code:"conflict"};const q=assetQuery(env,site,actor,a.requestId,now,s),m=await env.DB.prepare(q.sql).bind(...q.args).first<Asset>();
 if(!m||!validOwnMedia(m,site,now)||!etag.test(m.object_etag)||await mediaRightsHash(m)!==m.rights_hash)return {code:"conflict"};const obj=await env.MEDIA.head(m.object_key);if(!obj||obj.etag!==m.object_etag||obj.size!==m.size_bytes||obj.httpMetadata?.contentType!==m.mime_type)return {code:"conflict"};
 const commit=Date.now();if(commit<now||commit>=m.expires_at_ms||!mediaPlaybackReady(env,site))return {code:"conflict"};const fresh=assetQuery(env,site,actor,a.requestId,commit,s);const keys=["asset_id","object_key","mime_type","size_bytes","original_name","rights_consent_status","rights_expires_on","source_url","license","rights_holder","catalog_version","object_etag","rights_hash","expires_at_ms","request_id","title","review_version"] as const satisfies readonly(keyof Asset)[];
 row=await env.DB.prepare(`INSERT INTO community_media_playback_grants(site_id,version,state,request_id,review_version,asset_id,catalog_version,actor_id,actor_context_hash,request_nonce,object_key,object_etag,mime_type,size_bytes,rights_hash,recorded_at_ms,expires_at_ms) SELECT ?,?+1,'prepared',?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE coalesce((SELECT max(version) FROM community_media_playback_grants WHERE site_id=?),0)=? AND NOT EXISTS(SELECT 1 FROM community_media_playback_grants g WHERE g.site_id=? AND ${latest} AND g.state='prepared' AND g.expires_at_ms>?) AND EXISTS(SELECT 1 FROM (${fresh.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")}) ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(site,a.expectedVersion,a.requestId,m.review_version,m.asset_id,m.catalog_version,actor.userId,context,a.requestNonce,m.object_key,m.object_etag,m.mime_type,m.size_bytes,m.rights_hash,commit,Math.min(m.expires_at_ms,commit+600000),site,a.expectedVersion,site,commit,...fresh.args,...keys.map(k=>m[k])).first<Grant>();
 }else{
 if(!old||old.state!=="prepared"||old.request_id!==a.requestId)return {code:"conflict"};const f=managedLifecycleRequestFence(env,site,actor,now);
 row=await env.DB.prepare(`INSERT INTO community_media_playback_grants(site_id,version,state,request_id,review_version,asset_id,catalog_version,actor_id,actor_context_hash,request_nonce,object_key,object_etag,mime_type,size_bytes,rights_hash,recorded_at_ms,expires_at_ms) SELECT g.site_id,g.version+1,'revoked',g.request_id,g.review_version,g.asset_id,g.catalog_version,?,?,?,g.object_key,g.object_etag,g.mime_type,g.size_bytes,g.rights_hash,?,g.expires_at_ms FROM community_media_playback_grants g WHERE g.site_id=? AND g.version=? AND g.request_id=? AND g.state='prepared' AND ${latest} AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(actor.userId,context,a.requestNonce,now,site,a.expectedVersion,a.requestId,...f.values,...sf.args).first<Grant>();
 }
 if(!row||!validGrant(row))return {code:"conflict"};return {code:"ok",grant:project(row,a.action==="prepare")};
 }catch{return {code:"storage_unavailable"};}
}
/** Internal-only exact grant and current rights check for a separately enabled
 * private stream route. Never return the R2 key or actor context to a browser. */
export async function readPermittedPlaybackAsset(env:Env,site:string,actor:ManagedLifecycleActor,version:number,now=Date.now()){
 if(!mediaPlaybackReady(env,site)||!actor.host||!actor.userId||!actor.sessionHash||!integer(version,1,1000))return null;
 try{const s=await readMediaPlaybackSchemas(env);if(!s)return null;const g=await currentGrant(env,site,actor,now,s);if(!g||g.version!==version)return null;const m=await matchingAsset(env,site,actor,g,now,s);if(!m)return null;return {objectKey:m.object_key,etag:m.object_etag,mime:m.mime_type,size:m.size_bytes,expiresAtMs:g.expires_at_ms};}catch{return null;}
}
