/** Private Creator review; approval is not playback or publication. */
import type {Env} from "../types/env";
import {mediaRequestFlag,readMediaRequestSchemas} from "./community-media-request-chat";
import {mediaCatalogueEligibility,mediaFields,validOwnMedia,mediaRightsHash,type Media} from "./community-media-request-catalog";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,uid=/^[1-9]\d{0,31}$/u,alias=/^[a-z0-9][a-z0-9_-]{1,39}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export type MediaReviewAction={action:"approve"|"reject"|"cancel";requestId:string;reviewId:string;expectedVersion:0|1};
export function validMediaReviewAction(v:unknown):v is MediaReviewAction{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).sort().join(",")!=="action,expectedVersion,requestId,reviewId")return false;const a=v as MediaReviewAction;return typeof a.requestId==="string"&&uuid.test(a.requestId)&&typeof a.reviewId==="string"&&uuid.test(a.reviewId)&&((a.action==="approve"||a.action==="reject")&&a.expectedVersion===0||a.action==="cancel"&&a.expectedVersion===1);
}
export const mediaReviewReady=(env:Env,site:string)=>mediaRequestFlag(env,site)&&env.CREATOR_MEDIA_REQUEST_REVIEW_READY==="enabled";
const profile=[
 ["table","community_media_request_reviews","4a91fdcf33c540fdfe624ddea9c6496271924c95a7a49b375c56bc9aa75e8956"],
 ["index","community_media_review_global_time","29ea842c4715b682585babbd1a9a3bb42e80b2e911ae08ddab09b4e4b180ff9c"],
 ["trigger","community_media_review_guard","f5b671a1c88fff21fb66f5855300b0031de52a3c27d5ff57a2bbfbb87bb37419"],
 ["trigger","community_media_review_immutable_delete","d6067c79cdaadf144efb3ec661a9ddbd234017899fe4b36570173f7d30545b98"],
 ["trigger","community_media_review_immutable_update","8ac857075b4ccb215572a19fe1e52494ece75ec49ae9e6786bb472239f9f9255"],
 ["index","community_media_review_site_time","c4a2b9965328c771a0fc12a5ca4c241c3cf61774e803c293e177363ad093b851"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readMediaReviewSchemas(env:Env){
 try{const base=await readMediaRequestSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
const day=(now:number)=>new Date(now).toISOString().slice(0,10);
type Row={request_id:string;asset_id:string;title:string;request_alias:string;viewer_id:string;catalog_version:number;recorded_at_ms:number;expires_at_ms:number;review_version:number|null;review_state:"approved"|"rejected"|"cancelled"|null;metadata_current:number};
const rowSelect=`SELECT r.request_id,r.asset_id,c.title,c.request_alias,r.viewer_id,r.catalog_version,r.recorded_at_ms,r.expires_at_ms,v.version AS review_version,v.state AS review_state,CASE WHEN c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND EXISTS(SELECT 1 FROM media m WHERE m.site_id=c.site_id AND m.id=c.asset_id AND ${mediaCatalogueEligibility} AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes) THEN 1 ELSE 0 END AS metadata_current FROM community_media_requests r JOIN community_media_request_catalog c ON c.site_id=r.site_id AND c.asset_id=r.asset_id AND c.version=r.catalog_version LEFT JOIN community_media_request_reviews v ON v.site_id=r.site_id AND v.request_id=r.request_id AND v.version=(SELECT max(x.version) FROM community_media_request_reviews x WHERE x.site_id=r.site_id AND x.request_id=r.request_id)`;
function project(r:Row,now:number){
 if(!uuid.test(r.request_id)||!uuid.test(r.asset_id)||!uid.test(r.viewer_id)||typeof r.title!=="string"||r.title!==r.title.trim().normalize("NFC")||[...r.title].length<1||[...r.title].length>80||/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(r.title)||r.title.includes("{{")||r.title.includes("}}")||!alias.test(r.request_alias)||!integer(r.catalog_version,1,100)||!integer(r.recorded_at_ms,0,now)||r.expires_at_ms!==r.recorded_at_ms+3600000||![0,1].includes(r.metadata_current)||!(r.review_version===null&&r.review_state===null||r.review_version===1&&["approved","rejected"].includes(r.review_state??"")||r.review_version===2&&r.review_state==="cancelled"))return null;
 const state=r.review_state??"pending";return {requestId:r.request_id,title:r.title,alias:r.request_alias,requesterId:r.viewer_id,catalogVersion:r.catalog_version,recordedAtMs:r.recorded_at_ms,expiresAtMs:r.expires_at_ms,version:r.review_version??0,state,expired:r.expires_at_ms<=now,metadataCurrent:r.metadata_current===1};
}
export async function readMediaReviews(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!mediaReviewReady(env,site))return {code:"disabled"};if(!integer(now,0,Number.MAX_SAFE_INTEGER-3600000))return {code:"storage_unavailable"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};
 try{const s=await readMediaReviewSchemas(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=sfence(s);
 const q=await env.DB.prepare(rowSelect+` WHERE r.site_id=? AND ${f.sql} AND ${sf.sql} ORDER BY (v.state IS NULL AND r.expires_at_ms>?) DESC,(v.state='approved' AND r.expires_at_ms>?) DESC,r.recorded_at_ms,r.request_id LIMIT 100`).bind(day(now),site,...f.values,...sf.args,now,now).all<Row>();const rows=q.results.map(r=>project(r,now));if(rows.length>100||rows.some(r=>r===null)||new Set(rows.map(r=>r?.requestId)).size!==rows.length)return {code:"storage_unavailable"};return {code:"ok",sampledAt:now,requests:rows};
 }catch{return {code:"storage_unavailable"};}
}
type ExactAsset=Media&{bound_key:string;object_etag:string;rights_hash:string;catalog_version:number;expires_at_ms:number;channel_id:string};
function assetQuery(env:Env,site:string,actor:ManagedLifecycleActor,id:string,now:number,s:QuizSchemaObject[]){
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=sfence(s);
 return {sql:`SELECT ${mediaFields},c.object_key AS bound_key,c.object_etag,c.rights_hash,c.version AS catalog_version,r.expires_at_ms,r.channel_id FROM community_media_requests r JOIN community_media_request_catalog c ON c.site_id=r.site_id AND c.asset_id=r.asset_id AND c.version=r.catalog_version JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id WHERE r.site_id=? AND r.request_id=? AND NOT EXISTS(SELECT 1 FROM community_media_request_reviews v WHERE v.site_id=r.site_id AND v.request_id=r.request_id) AND r.expires_at_ms>? AND r.recorded_at_ms<=? AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND ${mediaCatalogueEligibility} AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes AND EXISTS(SELECT 1 FROM site_twitch_connections t WHERE t.site_id=r.site_id AND t.broadcaster_id=r.channel_id AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')) AND ${f.sql} AND ${sf.sql}`,args:[site,id,now,now,day(now),Math.ceil(now/1000),...f.values,...sf.args]};
}
export async function mutateMediaReview(env:Env,site:string,actor:ManagedLifecycleActor,a:MediaReviewAction,now=Date.now()){
 if(!mediaReviewReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validMediaReviewAction(a)||!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{const s=await readMediaReviewSchemas(env);if(!s)return {code:"schema_unavailable"};let exact={sql:"1",args:[] as readonly unknown[]};
 if(a.action==="approve"){const q=assetQuery(env,site,actor,a.requestId,now,s),m=await env.DB.prepare(q.sql).bind(...q.args).first<ExactAsset>();if(!m||!validOwnMedia(m,site,now)||await mediaRightsHash(m)!==m.rights_hash)return {code:"conflict"};
 const obj=await env.MEDIA.head(m.bound_key);if(!obj||obj.etag!==m.object_etag||obj.size!==m.size_bytes||obj.httpMetadata?.contentType!==m.mime_type)return {code:"conflict"};
 const commit=Date.now();if(commit<now||commit>=m.expires_at_ms||!mediaReviewReady(env,site))return {code:"conflict"};now=commit;const fresh=assetQuery(env,site,actor,a.requestId,now,s);const keys=["asset_id","object_key","mime_type","size_bytes","original_name","rights_consent_status","rights_expires_on","source_url","license","rights_holder","bound_key","object_etag","rights_hash","catalog_version","expires_at_ms","channel_id"] as const satisfies readonly(keyof ExactAsset)[];
 exact={sql:`EXISTS(SELECT 1 FROM (${fresh.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")})`,args:[...fresh.args,...keys.map(k=>m[k])]};}
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=sfence(s),state={approve:"approved",reject:"rejected",cancel:"cancelled"}[a.action];
 const out=await env.DB.prepare(`INSERT INTO community_media_request_reviews(site_id,request_id,version,state,actor_id,review_id,recorded_at_ms) SELECT ?,?,?+1,?,?,?,? WHERE EXISTS(SELECT 1 FROM community_media_requests WHERE site_id=? AND request_id=?) AND coalesce((SELECT max(version) FROM community_media_request_reviews WHERE site_id=? AND request_id=?),0)=? AND ${f.sql} AND ${sf.sql} AND ${exact.sql} ON CONFLICT DO NOTHING RETURNING version,state`).bind(site,a.requestId,a.expectedVersion,state,actor.userId,a.reviewId,now,site,a.requestId,site,a.requestId,a.expectedVersion,...f.values,...sf.args,...exact.args).first<{version:number;state:string}>();
 if(!out||out.version!==a.expectedVersion+1||out.state!==state)return {code:"conflict"};return {code:"ok",requestId:a.requestId,version:out.version,state};
 }catch{return {code:"storage_unavailable"};}
}
