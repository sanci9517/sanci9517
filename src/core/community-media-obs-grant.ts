/** Separate exact OBS preparation consent for the existing capability.
 * Does not create tokens, serve bytes or start playback. */
import type {Env} from "../types/env";
import {mediaPlaybackReady,readMediaPlaybackSchemas,readPermittedPlaybackAsset,readMediaPlayback,privatePlaybackContextHash} from "./community-media-playback";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {requestHostSiteBinding,resolvedRequestSite} from "./site-domain";
import {hashChatbotOverlayToken} from "./chatbot-overlay";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u;
export type MediaOBSAction={action:"prepare";privateVersion:number;expectedVersion:number;requestNonce:string;rightsConfirmed:true}|{action:"revoke";expectedVersion:number;requestNonce:string};
export function validMediaOBSAction(v:unknown):v is MediaOBSAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as MediaOBSAction;if(typeof a.requestNonce!=="string"||!uuid.test(a.requestNonce)||!int(a.expectedVersion,0,999))return false;
 const k=Object.keys(v).sort().join(",");return a.action==="prepare"?k==="action,expectedVersion,privateVersion,requestNonce,rightsConfirmed"&&int(a.privateVersion,1,1000)&&a.rightsConfirmed===true:a.action==="revoke"&&k==="action,expectedVersion,requestNonce"&&a.expectedVersion>0;
}
export const mediaOBSReady=(env:Env,site:string)=>mediaPlaybackReady(env,site)&&env.CREATOR_MEDIA_OBS_GRANT_READY==="enabled";
const profile=[
 ["index","community_media_obs_global_time","aea1d570f6f36a28c2df43e5ad7e34a513dee11f3706700fffc7e80ab986d416"],
 ["table","community_media_obs_grants","8172654f094f544e1dce5f2384aff92aa27a9b9e3cd7fe2cb7376f81fa35a72d"],
 ["trigger","community_media_obs_guard","cdc9e8c4a3d8be311b45d1d7f97c2b5b345b28313e822f5bf3568d7721ce2935"],
 ["trigger","community_media_obs_immutable_delete","144f6ec4bdf6228fad693f75da201f369b1858644be0c1c1817f9105704d8a90"],
 ["trigger","community_media_obs_immutable_update","72e2f46c749dadd350634017e0e6c38c2f23455dbe348b32ed2b93f90e2153ff"],
 ["index","community_media_obs_site_time","f6a7e7092d31f35a523c8eee21808f2b46f118a5df0ba992bbb49d2c9475409c"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readMediaOBSSchemas(env:Env){
 try{const base=await readMediaPlaybackSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
type Grant={version:number;state:"prepared"|"revoked";private_version:number;overlay_id:string;token_hash:string;actor_id:string;actor_session_hash:string;actor_origin:string;recorded_at_ms:number;expires_at_ms:number};
const cols="version,state,private_version,overlay_id,token_hash,actor_id,actor_session_hash,actor_origin,recorded_at_ms,expires_at_ms";
const latest="g.version=(SELECT max(x.version) FROM community_media_obs_grants x WHERE x.site_id=g.site_id)";
const validGrant=(g:Grant)=>int(g.version,1,1000)&&["prepared","revoked"].includes(g.state)&&int(g.private_version,1,1000)&&g.overlay_id==="main"&&hex.test(g.token_hash)&&typeof g.actor_id==="string"&&g.actor_id.length>0&&typeof g.actor_session_hash==="string"&&g.actor_session_hash.length>0&&typeof g.actor_origin==="string"&&int(g.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)&&int(g.expires_at_ms,0,Number.MAX_SAFE_INTEGER);
const view=(g:Grant|null,visible:boolean)=>g?{version:g.version,state:g.state,privateVersion:g.private_version,expiresAtMs:g.expires_at_ms,visible}:null;
async function adminGrant(env:Env,site:string,a:ManagedLifecycleActor,now:number,s:QuizSchemaObject[]){const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);return env.DB.prepare("SELECT "+cols+" FROM community_media_obs_grants g WHERE g.site_id=? AND "+latest+" AND "+f.sql+" AND "+sf.sql).bind(site,...f.values,...sf.args).first<Grant>();}
async function liveToken(env:Env,site:string,now:number,a?:ManagedLifecycleActor){const f=a?managedLifecycleRequestFence(env,site,a,now):{sql:"1",values:[] as string[]};return env.DB.prepare("SELECT token_hash,expires_at_ms FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main' AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>? AND "+f.sql).bind(site,now,...f.values).first<{token_hash:string;expires_at_ms:number}>();}
export async function readMediaOBSAdmin(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!mediaOBSReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await readMediaOBSSchemas(env);if(!s)return {code:"schema_unavailable"};const g=await adminGrant(env,site,a,now,s),token=await liveToken(env,site,now,a),priv=await readMediaPlayback(env,site,a,now);
 if(g&&!validGrant(g)||priv.code!=="ok")return {code:"storage_unavailable"};
 const p=priv.grant,visible=!!(g&&g.state==="prepared"&&g.expires_at_ms>now&&token?.token_hash===g.token_hash&&g.actor_id===a.userId&&g.actor_session_hash===a.sessionHash&&g.actor_origin===a.host.origin&&p?.canLoad&&p.version===g.private_version);
 return {code:"ok",grant:view(g,visible),tokenReady:!!(token&&hex.test(token.token_hash)),privateVersion:p?.canLoad?p.version:null};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateMediaOBSGrant(env:Env,site:string,a:ManagedLifecycleActor,action:MediaOBSAction,now=Date.now()){
 if(!mediaOBSReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||a.userId.length>128||!a.sessionHash||a.sessionHash.length>128||!validMediaOBSAction(action)||!int(now,0,Number.MAX_SAFE_INTEGER-600000))return {code:"invalid"};
 try{const s=await readMediaOBSSchemas(env);if(!s)return {code:"schema_unavailable"};const old=await adminGrant(env,site,a,now,s);if(old&&!validGrant(old)||(old?.version??0)!==action.expectedVersion)return {code:"conflict"};const sf=sfence(s);let row:Grant|null;
 if(action.action==="prepare"){
 const token=await liveToken(env,site,now,a),asset=await readPermittedPlaybackAsset(env,site,a,action.privateVersion,now);if(!token||!hex.test(token.token_hash)||!asset)return {code:"conflict"};
 const commit=Date.now();if(commit<now||!mediaOBSReady(env,site))return {code:"conflict"};const expiry=Math.min(token.expires_at_ms,asset.expiresAtMs,commit+600000);if(expiry<=commit)return {code:"conflict"};const f=managedLifecycleRequestFence(env,site,a,commit),ctx=await privatePlaybackContextHash(site,a);
 // Complete fresh rights/grant check; final INSERT also binds the exact active
 // private grant and token hash and original actor/session/host.
 const fresh=await readPermittedPlaybackAsset(env,site,a,action.privateVersion,commit);if(!fresh||fresh.objectKey!==asset.objectKey||fresh.etag!==asset.etag||fresh.size!==asset.size||fresh.mime!==asset.mime)return {code:"conflict"};
 row=await env.DB.prepare(`INSERT INTO community_media_obs_grants(site_id,version,state,private_version,overlay_id,token_hash,actor_id,actor_session_hash,actor_origin,request_nonce,recorded_at_ms,expires_at_ms) SELECT ?,?+1,'prepared',?,'main',?,?,?,?,?,?,? WHERE coalesce((SELECT max(version) FROM community_media_obs_grants WHERE site_id=?),0)=? AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=? AND t.overlay_id='main' AND t.token_hash=? AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>=?) AND EXISTS(SELECT 1 FROM community_media_playback_grants p WHERE p.site_id=? AND p.version=? AND p.state='prepared' AND p.actor_context_hash=? AND p.expires_at_ms>=? AND p.version=(SELECT max(v.version) FROM community_media_playback_grants v WHERE v.site_id=p.site_id) AND p.object_key=? AND p.object_etag=? AND p.mime_type=? AND p.size_bytes=?) AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(site,action.expectedVersion,action.privateVersion,token.token_hash,a.userId,a.sessionHash,a.host.origin,action.requestNonce,commit,expiry,site,action.expectedVersion,site,token.token_hash,expiry,site,action.privateVersion,ctx,expiry,asset.objectKey,asset.etag,asset.mime,asset.size,...f.values,...sf.args).first<Grant>();
 }else{
 if(!old||old.state!=="prepared")return {code:"conflict"};const f=managedLifecycleRequestFence(env,site,a,now);
 row=await env.DB.prepare(`INSERT INTO community_media_obs_grants(site_id,version,state,private_version,overlay_id,token_hash,actor_id,actor_session_hash,actor_origin,request_nonce,recorded_at_ms,expires_at_ms) SELECT g.site_id,g.version+1,'revoked',g.private_version,g.overlay_id,g.token_hash,?,?,?,?,?,g.expires_at_ms FROM community_media_obs_grants g WHERE g.site_id=? AND g.version=? AND g.state='prepared' AND ${latest} AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(a.userId,a.sessionHash,a.host.origin,action.requestNonce,now,site,action.expectedVersion,...f.values,...sf.args).first<Grant>();
 }
 if(!row||!validGrant(row))return {code:"conflict"};return {code:"ok",grant:view(row,action.action==="prepare")};
 }catch{return {code:"storage_unavailable"};}
}
/** The OBS server reconstructs an exact original authorized actor/session only
 * from the stored consent plus the already authenticated existing capability.
 * No token/hash/session values may leave this module in a public DTO. */
export async function readPermittedOBSMedia(env:Env,site:string,request:Request,now=Date.now()){
 if(!mediaOBSReady(env,site))return null;
 try{const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env),origin=new URL(request.url).origin;if(!host||host.siteId!==site||resolved?.siteId!==site)return null;
 const raw=/^Bearer (cbov1_[0-9a-f]{64})$/iu.exec(request.headers.get("Authorization")??"")?.[1],token=await hashChatbotOverlayToken(raw);if(!token)return null;
 const s=await readMediaOBSSchemas(env);if(!s)return null;const sf=sfence(s),g=await env.DB.prepare("SELECT "+cols+" FROM community_media_obs_grants g WHERE g.site_id=? AND "+latest+" AND g.state='prepared' AND g.expires_at_ms>? AND g.recorded_at_ms<=? AND g.token_hash=? AND g.actor_origin=? AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=g.site_id AND t.overlay_id=g.overlay_id AND t.token_hash=g.token_hash AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?) AND "+sf.sql).bind(site,now,now,token,origin,now,...sf.args).first<Grant>();
 if(!g||!validGrant(g))return null;const a:ManagedLifecycleActor={userId:g.actor_id,sessionHash:g.actor_session_hash,host:{...host,origin}};
 const asset=await readPermittedPlaybackAsset(env,site,a,g.private_version,now);if(!asset)return null;return {asset,obsVersion:g.version,privateVersion:g.private_version,expiresAtMs:Math.min(g.expires_at_ms,asset.expiresAtMs),actor:a,tokenHash:token};
 }catch{return null;}
}
export async function readMediaOBSProjection(env:Env,site:string,request:Request,now=Date.now()){
 const g=await readPermittedOBSMedia(env,site,request,now);return g?{state:"prepared",version:g.obsVersion,expiresInMs:Math.min(15000,g.expiresAtMs-now)}:null;
}
