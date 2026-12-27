/** Private catalogue for explicitly rights-cleared own uploads. Metadata/R2 HEAD
 * only, never downloads, plays, requests or publishes a file. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {quizSchemaFence,type QuizSchemaObject} from "./community-quiz-drafts";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u,alias=/^[a-z0-9][a-z0-9_-]{1,39}$/u,etag=/^[a-fA-F0-9-]{1,128}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
const text=(v:unknown,max:number):v is string=>typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=1&&[...v].length<=max&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(v)&&!v.includes("{{")&&!v.includes("}}");
const mimes=["audio/mpeg","audio/ogg","audio/wav","video/webm"];
export type MediaCatalogueAction={action:"bind";assetId:string;expectedVersion:number;requestId:string;alias:string;title:string;declaredSeconds:number;rightsConfirmed:true}|{action:"revoke";assetId:string;expectedVersion:number;requestId:string};
export function validMediaCatalogueAction(v:unknown):v is MediaCatalogueAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as MediaCatalogueAction;if(typeof a.assetId!=="string"||!uuid.test(a.assetId)||typeof a.requestId!=="string"||!uuid.test(a.requestId)||!integer(a.expectedVersion,0,99))return false;
 return a.action==="bind"?exact(v,["action","assetId","expectedVersion","requestId","alias","title","declaredSeconds","rightsConfirmed"])&&typeof a.alias==="string"&&alias.test(a.alias)&&text(a.title,80)&&integer(a.declaredSeconds,1,600)&&a.rightsConfirmed===true:a.action==="revoke"&&a.expectedVersion>0&&exact(v,["action","assetId","expectedVersion","requestId"]);
}
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const profile=[
 ["table","community_media_request_catalog","93bd1545f609243fc5b830c6a2e215416ab0fb128ccdc863fbfb5b9fa8cfb6de"],
 ["index","community_media_request_catalog_global_time","df6051d91aea43a7e408d071a5e2702c733fd79582effeb132f8a33c8b79f321"],
 ["trigger","community_media_request_catalog_guard","44c09a39cfa86289d6444b66c279510bdad30804c0f8c6a17873910b743a9bfb"],
 ["trigger","community_media_request_catalog_immutable_delete","9d2e699dbe538937abb9d1a1b2b5ec7eb0e6f28eea6cffef663fdeedec97ac2e"],
 ["trigger","community_media_request_catalog_immutable_update","f4072e510466f95aca7f57fb37fc806aeaa4c72e0385a3899fc814f7fc4cba65"],
 ["index","community_media_request_catalog_site_time","92bbbbd7a111dd5e58248a254016388eb7e97f5f37b4693f99bcf77001878314"]
] as const;
export async function readMediaCatalogueSchemas(env:Env){
 try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(p=>p[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}
}
export const mediaCatalogueReady=(env:Env,site:string)=>managedTenantRuntimeAllowed(env,site)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_MEDIA_REQUEST_CATALOG_READY==="enabled";
export type Media={asset_id:string;object_key:string;mime_type:string;size_bytes:number;original_name:string;rights_consent_status:string;rights_expires_on:string;source_url:string;license:string;rights_holder:string};
export const mediaFields="m.id AS asset_id,m.object_key,m.mime_type,m.size_bytes,m.original_name,m.rights_consent_status,m.rights_expires_on,m.source_url,m.license,m.rights_holder";
export const mediaCatalogueEligibility="m.archived_at IS NULL AND m.source_url='' AND length(trim(m.license))>0 AND length(trim(m.rights_holder))>0 AND m.mime_type IN ('audio/mpeg','audio/ogg','audio/wav','video/webm') AND m.size_bytes BETWEEN 1 AND 52428800 AND m.rights_consent_status IN ('granted','not_required') AND (m.rights_expires_on='' OR date(m.rights_expires_on,'+0 days')=m.rights_expires_on AND m.rights_expires_on>=?)";
const day=(now:number)=>new Date(now).toISOString().slice(0,10);
export function validOwnMedia(m:Media,site:string,now:number){
 const prefix="sites/"+encodeURIComponent(site)+"/media/";return uuid.test(m.asset_id)&&typeof m.object_key==="string"&&m.object_key.startsWith(prefix)&&uuid.test(m.object_key.slice(prefix.length))&&mimes.includes(m.mime_type)&&integer(m.size_bytes,1,52428800)&&m.source_url===""&&text(m.license,120)&&text(m.rights_holder,120)&&["granted","not_required"].includes(m.rights_consent_status)&&typeof m.rights_expires_on==="string"&&(m.rights_expires_on===""||/^\d{4}-\d{2}-\d{2}$/u.test(m.rights_expires_on)&&m.rights_expires_on>=day(now));
}
export const mediaRightsHash=(m:Media)=>hashText(JSON.stringify([m.rights_consent_status,m.rights_expires_on,m.source_url,m.license,m.rights_holder]));
type Bound={asset_id:string;version:number;state:string;request_alias:string;title:string;declared_seconds:number;object_key:string;object_etag:string;mime_type:string;size_bytes:number;rights_hash:string};
const boundFields="asset_id,version,state,request_alias,title,declared_seconds,object_key,object_etag,mime_type,size_bytes,rights_hash";
const latest="c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id)";
function project(c:Bound,metadataCurrent:boolean){return {assetId:c.asset_id,version:c.version,state:c.state,alias:c.request_alias,title:c.title,declaredSeconds:c.declared_seconds,metadataCurrent};}
function validBound(c:Bound){return uuid.test(c.asset_id)&&integer(c.version,1,100)&&["bound","revoked"].includes(c.state)&&alias.test(c.request_alias)&&text(c.title,80)&&integer(c.declared_seconds,1,600)&&mimes.includes(c.mime_type)&&integer(c.size_bytes,1,52428800)&&hex.test(c.rights_hash)&&etag.test(c.object_etag);}
export async function readMediaCatalogue(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!mediaCatalogueReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};
 try{const schema=await readMediaCatalogueSchemas(env);if(!schema)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(schema);
 const own=await env.DB.prepare("SELECT "+mediaFields+" FROM media m WHERE m.site_id=? AND "+mediaCatalogueEligibility+" AND "+f.sql+" AND "+sf.sql+" ORDER BY m.created_at DESC,m.id LIMIT 80").bind(site,day(now),...f.values,...sf.args).all<Media>();
 const catalog=await env.DB.prepare("SELECT "+boundFields+" FROM community_media_request_catalog c WHERE c.site_id=? AND "+latest+" AND "+f.sql+" AND "+sf.sql+" ORDER BY c.recorded_at_ms DESC,c.asset_id LIMIT 101").bind(site,...f.values,...sf.args).all<Bound>();if(catalog.results.length>100||catalog.results.some(c=>!validBound(c)))return {code:"storage_unavailable"};
 const media=own.results.filter(m=>validOwnMedia(m,site,now));const boundMedia=await env.DB.prepare("SELECT "+mediaFields+" FROM media m JOIN community_media_request_catalog c ON c.site_id=m.site_id AND c.asset_id=m.id WHERE c.site_id=? AND c.state='bound' AND "+latest+" AND "+mediaCatalogueEligibility+" AND "+f.sql+" AND "+sf.sql+" LIMIT 50").bind(site,day(now),...f.values,...sf.args).all<Media>();const verified=boundMedia.results.filter(m=>validOwnMedia(m,site,now));const rows=await Promise.all(catalog.results.map(async c=>{const m=verified.find(x=>x.asset_id===c.asset_id);return project(c,!!m&&c.state==="bound"&&m.object_key===c.object_key&&m.mime_type===c.mime_type&&m.size_bytes===c.size_bytes&&await mediaRightsHash(m)===c.rights_hash);}));
 return {code:"ok",catalog:rows,media:media.map(m=>({assetId:m.asset_id,name:text(m.original_name,120)?m.original_name:"Saját média",mime:m.mime_type,size:m.size_bytes,expiresOn:m.rights_expires_on}))};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateMediaCatalogue(env:Env,site:string,actor:ManagedLifecycleActor,a:MediaCatalogueAction,now=Date.now()){
 if(!mediaCatalogueReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validMediaCatalogueAction(a)||!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{const schema=await readMediaCatalogueSchemas(env);if(!schema)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(schema);let row:Bound|null;
 if(a.action==="bind"){
 const m=await env.DB.prepare("SELECT "+mediaFields+" FROM media m WHERE m.site_id=? AND m.id=? AND "+mediaCatalogueEligibility+" AND "+f.sql+" AND "+sf.sql).bind(site,a.assetId,day(now),...f.values,...sf.args).first<Media>();if(!m||!validOwnMedia(m,site,now))return {code:"conflict"};
 const obj=await env.MEDIA.head(m.object_key);if(!obj||!etag.test(obj.etag)||obj.size!==m.size_bytes||obj.httpMetadata?.contentType!==m.mime_type)return {code:"conflict"};
 const r=await mediaRightsHash(m),commit=Date.now();if(commit<now||!mediaCatalogueReady(env,site))return {code:"conflict"};const effect=managedLifecycleRequestFence(env,site,actor,commit);
 row=await env.DB.prepare(`INSERT INTO community_media_request_catalog(site_id,asset_id,version,state,request_alias,title,declared_seconds,object_key,object_etag,mime_type,size_bytes,rights_hash,actor_id,request_id,recorded_at_ms) SELECT ?,?,?+1,'bound',?,?,?,?,?,?,?,?,?,?,? FROM media m WHERE m.site_id=? AND m.id=? AND ${mediaCatalogueEligibility} AND m.object_key=? AND m.mime_type=? AND m.size_bytes=? AND m.rights_consent_status=? AND m.rights_expires_on=? AND m.source_url=? AND m.license=? AND m.rights_holder=? AND coalesce((SELECT max(version) FROM community_media_request_catalog WHERE site_id=? AND asset_id=?),0)=? AND ${effect.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${boundFields}`).bind(site,a.assetId,a.expectedVersion,a.alias,a.title,a.declaredSeconds,m.object_key,obj.etag,m.mime_type,m.size_bytes,r,actor.userId,a.requestId,commit,site,a.assetId,day(commit),m.object_key,m.mime_type,m.size_bytes,m.rights_consent_status,m.rights_expires_on,m.source_url,m.license,m.rights_holder,site,a.assetId,a.expectedVersion,...effect.values,...sf.args).first<Bound>();
 }else{
 row=await env.DB.prepare(`INSERT INTO community_media_request_catalog(site_id,asset_id,version,state,request_alias,title,declared_seconds,object_key,object_etag,mime_type,size_bytes,rights_hash,actor_id,request_id,recorded_at_ms) SELECT c.site_id,c.asset_id,c.version+1,'revoked',c.request_alias,c.title,c.declared_seconds,c.object_key,c.object_etag,c.mime_type,c.size_bytes,c.rights_hash,?,?,? FROM community_media_request_catalog c WHERE c.site_id=? AND c.asset_id=? AND c.version=? AND c.state='bound' AND ${latest} AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${boundFields}`).bind(actor.userId,a.requestId,now,site,a.assetId,a.expectedVersion,...f.values,...sf.args).first<Bound>();
 }
 if(!row||!validBound(row))return {code:"conflict"};return {code:"ok",entry:project(row,a.action==="bind")};
 }catch{return {code:"storage_unavailable"};}
}
