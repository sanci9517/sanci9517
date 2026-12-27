/** Independently consented public title, based on a fresh browser observation.
 * Does not claim audible output and never discloses media bytes or requester. */
import type {Env} from "../types/env";
import {mediaOBSReportReady,readMediaOBSReportAdmin,readMediaOBSReportSchemas} from "./community-media-obs-report";
import {readMediaOBSAdmin} from "./community-media-obs-grant";
import {readMediaPlayback} from "./community-media-playback";
import {mediaCatalogueEligibility} from "./community-media-request-catalog";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {requestHostSiteBinding} from "./site-domain";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
export type MediaNowPlayingAction={action:"publish";expectedVersion:number;obsVersion:number;privateVersion:number;requestNonce:string;titleConfirmed:true}|{action:"revoke";expectedVersion:number;requestNonce:string};
export function validMediaNowPlayingAction(v:unknown):v is MediaNowPlayingAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as MediaNowPlayingAction;if(typeof a.requestNonce!=="string"||!uuid.test(a.requestNonce)||!int(a.expectedVersion,0,999))return false;
 const k=Object.keys(v).sort().join(",");return a.action==="publish"?k==="action,expectedVersion,obsVersion,privateVersion,requestNonce,titleConfirmed"&&int(a.obsVersion,1,1000)&&int(a.privateVersion,1,1000)&&a.titleConfirmed===true:a.action==="revoke"&&k==="action,expectedVersion,requestNonce"&&a.expectedVersion>0;
}
export const mediaNowPlayingReady=(env:Env,site:string)=>env.CREATOR_MEDIA_NOW_PLAYING_READY==="enabled"&&mediaOBSReportReady(env,site);
const profile=[
 ["index","community_media_now_playing_global_time","d96caa5cf544c48d9b3b9100fd6a9e7927f4a27c3a9bbd874d790a438e25ff11"],
 ["table","community_media_now_playing_grants","99d040ce8f4656518e4ff011af526e4e80c5982b14c0dc2d8ee734e4223831e3"],
 ["trigger","community_media_now_playing_guard","dd273791985c387a0bf46225a1c480253434e1be3f47a33a5d753f02f602a5bf"],
 ["trigger","community_media_now_playing_immutable_delete","fb5f79bc9521251252eb871f4d56f069757a2dd21090ff543ed2619573c4f9e7"],
 ["trigger","community_media_now_playing_immutable_update","ee63c25afe590c18c2b15efba03ae0058e5ac01eb6d836035d23c37af9234b72"],
 ["index","community_media_now_playing_site_time","09828d85972703de325c85da3f1b39255be675d5946d015924f60a8811a16559"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
async function schemas(env:Env){try{const base=await readMediaOBSReportSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
type Grant={version:number;state:"visible"|"revoked";obs_version:number;private_version:number;actor_id:string;actor_session_hash:string;actor_origin:string;recorded_at_ms:number;expires_at_ms:number};
const cols="version,state,obs_version,private_version,actor_id,actor_session_hash,actor_origin,recorded_at_ms,expires_at_ms";
const latest="g.version=(SELECT max(x.version) FROM community_media_now_playing_grants x WHERE x.site_id=g.site_id)";
const valid=(g:Grant)=>int(g.version,1,1000)&&["visible","revoked"].includes(g.state)&&int(g.obs_version,1,1000)&&int(g.private_version,1,1000)&&typeof g.actor_id==="string"&&typeof g.actor_session_hash==="string"&&typeof g.actor_origin==="string"&&int(g.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)&&int(g.expires_at_ms,0,Number.MAX_SAFE_INTEGER);
const view=(g:Grant|null,now:number)=>g?{version:g.version,state:g.state,obsVersion:g.obs_version,privateVersion:g.private_version,expiresAtMs:g.expires_at_ms,expired:g.expires_at_ms<=now}:null;
async function current(env:Env,site:string,s:QuizSchemaObject[],now:number,a?:ManagedLifecycleActor){const sf=sfence(s),f=a?managedLifecycleRequestFence(env,site,a,now):{sql:"1",values:[] as string[]};return env.DB.prepare("SELECT "+cols+" FROM community_media_now_playing_grants g WHERE g.site_id=? AND "+latest+" AND "+f.sql+" AND "+sf.sql).bind(site,...f.values,...sf.args).first<Grant>();}
async function candidate(env:Env,site:string,a:ManagedLifecycleActor,now:number){
 const obs=await readMediaOBSAdmin(env,site,a,now);if(obs.code!=="ok"||!obs.grant?.visible)return null;const p=await readMediaPlayback(env,site,a,now);if(p.code!=="ok"||!p.grant?.canLoad||p.grant.version!==obs.grant.privateVersion)return null;
 const r=p.requests?.find(x=>x.requestId===p.grant?.requestId);if(!r||typeof r.title!=="string"||[...r.title].length<1||[...r.title].length>80)return null;
 const expiresAtMs=Math.min(obs.grant.expiresAtMs,p.grant.expiresAtMs,r.expiresAtMs);if(expiresAtMs<=now)return null;return {obsVersion:obs.grant.version,privateVersion:p.grant.version,title:r.title,expiresAtMs};
}
export async function readMediaNowPlayingAdmin(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!mediaNowPlayingReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const old=await current(env,site,s,now,a);if(old&&!valid(old))return {code:"storage_unavailable"};return {code:"ok",grant:view(old,now),candidate:await candidate(env,site,a,now)};}catch{return {code:"storage_unavailable"};}
}
export async function mutateMediaNowPlaying(env:Env,site:string,a:ManagedLifecycleActor,action:MediaNowPlayingAction,now=Date.now()){
 if(!mediaNowPlayingReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||a.userId.length>128||!a.sessionHash||a.sessionHash.length>128||!validMediaNowPlayingAction(action))return {code:"invalid"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const old=await current(env,site,s,now,a);if(old&&!valid(old)||(old?.version??0)!==action.expectedVersion)return {code:"conflict"};let ov:number,pv:number,expiry:number,state:Grant["state"];
 if(action.action==="publish"){const c=await candidate(env,site,a,now);if(!c||c.obsVersion!==action.obsVersion||c.privateVersion!==action.privateVersion)return {code:"conflict"};now=Math.max(now,Date.now());expiry=Math.min(c.expiresAtMs,now+600000);if(expiry<=now)return {code:"conflict"};ov=c.obsVersion;pv=c.privateVersion;state="visible";}
 else{if(!old||old.state!=="visible")return {code:"conflict"};ov=old.obs_version;pv=old.private_version;expiry=old.expires_at_ms;state="revoked";}
 const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s),row=await env.DB.prepare(`INSERT INTO community_media_now_playing_grants(site_id,version,state,obs_version,private_version,actor_id,actor_session_hash,actor_origin,request_nonce,recorded_at_ms,expires_at_ms) SELECT ?,?+1,?,?,?,?,?,?,?,?,? WHERE coalesce((SELECT max(version) FROM community_media_now_playing_grants WHERE site_id=?),0)=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(site,action.expectedVersion,state,ov,pv,a.userId,a.sessionHash,a.host.origin,action.requestNonce,now,expiry,site,action.expectedVersion,...f.values,...sf.args).first<Grant>();if(!row||!valid(row)||row.version!==action.expectedVersion+1)return {code:"conflict"};return {code:"ok",grant:view(row,now)};
 }catch{return {code:"storage_unavailable"};}
}
/** Caller must independently fence public host/slug. Exact current grant and
 * observed browser playing state, not audible output confirmation. */
export async function readMediaNowPlayingMetadata(env:Env,site:string,now=Date.now()){
 if(!mediaNowPlayingReady(env,site))return null;
 try{const s=await schemas(env);if(!s)return null;const g=await current(env,site,s,now);if(!g||!valid(g)||g.state!=="visible"||g.recorded_at_ms>now||g.expires_at_ms<=now||g.expires_at_ms>g.recorded_at_ms+600000)return null;
 const u=new URL(g.actor_origin);if(u.protocol!=="https:"||u.origin!==g.actor_origin)return null;const h=requestHostSiteBinding(new Request(u),env);if(!h||h.siteId!==site)return null;const a:ManagedLifecycleActor={userId:g.actor_id,sessionHash:g.actor_session_hash,host:{...h,origin:u.origin}};
 const c=await candidate(env,site,a,now);if(!c||c.obsVersion!==g.obs_version||c.privateVersion!==g.private_version)return null;const observation=await readMediaOBSReportAdmin(env,site,a,now),r=observation.report;if(observation.code!=="ok"||!r||r.state!=="playing"||r.obsVersion!==g.obs_version)return null;
 const finalNow=Math.max(now,Date.now()),f=managedLifecycleRequestFence(env,site,a,finalNow),sf=sfence(s);
 const fresh=await env.DB.prepare(`SELECT g.expires_at_ms FROM community_media_now_playing_grants g JOIN community_media_obs_grants o ON o.site_id=g.site_id AND o.version=g.obs_version JOIN community_media_playback_grants p ON p.site_id=g.site_id AND p.version=g.private_version JOIN community_media_obs_transport t ON t.site_id=g.site_id AND t.obs_version=g.obs_version WHERE g.site_id=? AND g.version=? AND ${latest} AND g.state='visible' AND g.expires_at_ms>? AND o.state='prepared' AND o.expires_at_ms>? AND o.version=(SELECT max(x.version) FROM community_media_obs_grants x WHERE x.site_id=o.site_id) AND p.state='prepared' AND p.expires_at_ms>? AND p.version=(SELECT max(x.version) FROM community_media_playback_grants x WHERE x.site_id=p.site_id) AND t.version=? AND t.state='playing' AND t.version=(SELECT max(x.version) FROM community_media_obs_transport x WHERE x.site_id=t.site_id) AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens k WHERE k.site_id=o.site_id AND k.overlay_id=o.overlay_id AND k.token_hash=o.token_hash AND k.enabled=1 AND k.revoked_at_ms IS NULL AND k.expires_at_ms>?) AND EXISTS(SELECT 1 FROM community_media_request_catalog c JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id JOIN community_media_request_reviews v ON v.site_id=p.site_id AND v.request_id=p.request_id AND v.version=(SELECT max(x.version) FROM community_media_request_reviews x WHERE x.site_id=v.site_id AND x.request_id=v.request_id) WHERE c.site_id=p.site_id AND c.asset_id=p.asset_id AND c.version=p.catalog_version AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND v.state='approved' AND v.version=p.review_version AND ${mediaCatalogueEligibility} AND m.object_key=p.object_key AND m.mime_type=p.mime_type AND m.size_bytes=p.size_bytes) AND (SELECT state FROM community_media_obs_reports r WHERE r.site_id=g.site_id AND r.obs_version=g.obs_version AND r.transport_version=t.version AND r.recorded_at_ms BETWEEN ? AND ? ORDER BY r.recorded_at_ms DESC,r.rowid DESC LIMIT 1)='playing' AND ${f.sql} AND ${sf.sql}`).bind(site,g.version,finalNow,finalNow,finalNow,r.transportVersion,finalNow,new Date(finalNow).toISOString().slice(0,10),finalNow-20000,finalNow,...f.values,...sf.args).first<{expires_at_ms:number}>();
 const validForMs=Math.min(10000,g.expires_at_ms-finalNow,c.expiresAtMs-finalNow,r.observedAtMs+20000-finalNow);return fresh&&validForMs>0?{title:c.title,status:"browser_reported_playing",validForMs}:null;
 }catch{return null;}
}
