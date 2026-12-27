import type {Env} from "../types/env";
import {subathonReady,readSubathonClockSchema} from "./community-subathon-clock-store";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {requestHostSiteBinding,resolvedRequestSite} from "./site-domain";
import {hashChatbotOverlayToken} from "./chatbot-overlay";
import {quizSchemaFence,type QuizSchemaObject} from "./community-quiz-drafts";
import {validSubathonClock,type SubathonClock} from "./community-subathon-clock";
import {projectSubathonOBS} from "./community-subathon-obs-model";
const profile=[
 ["index","community_subathon_obs_global_time","1c58eb8e28a19fc2526ac3714c01bc35d0780959c5acbc80f4ae4cd450ae8b92"],
 ["table","community_subathon_obs_grants","b37f450fcea8fc73b97f6db9c4b41d57b75fc06ddeff3db39d3a29abb5159b65"],
 ["trigger","community_subathon_obs_guard","f56b7bb55b51e95c6131f9dc0b33386fc40c03d83e02d058094dd20b5b3642ae"],
 ["trigger","community_subathon_obs_immutable_delete","402f712af9a45fe982b7de965f6e7c940829ae801ea432f8250b88407f56ba14"],
 ["trigger","community_subathon_obs_immutable_update","ba0d9594f49c8bb1dd1816ca82f48efbd3d8b5f52ebcd5e1091ccf0106791ae6"],
 ["index","community_subathon_obs_site_time","8114dbb7cdbf96d3758e1076b711f91e56adf49392cd7c4c3132eba95fbc1fa0"]
] as const;
const hex=/^[a-f0-9]{64}$/u;
export async function readSubathonOBSSchemas(env:Env){
 try{
  const base=await readSubathonClockSchema(env);if(!base)return null;
  const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();
  if(r.results.length!==profile.length)return null;
  for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string")return null;
   const h=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS","")))),b=>b.toString(16).padStart(2,"0")).join("");if(h!==p[2])return null;
  }return [...base,...r.results];
 }catch{return null;}
}
// Intentionally separate and absent from the production bindings until exact review.
export const subathonOBSReady=(env:Env,site:string)=>subathonReady(env,site)&&env.CREATOR_SUBATHON_OBS_READY==="enabled";
type ActorRow={version:number;actor_id:string;actor_session_hash:string;actor_origin:string};
type ProjectionRow={grant_version:number;grant_state:"prepared"|"revoked";start_version:number;grant_recorded_ms:number;grant_expires_ms:number;current_token_expiry:number;current_start_version:number;version:number;state:SubathonClock["state"];cap_ms:number;allocated_ms:number;remaining_ms:number;recorded_at_ms:number;deadline_ms:number|null};
const latest="g.version=(SELECT max(x.version) FROM community_subathon_obs_grants x WHERE x.site_id=g.site_id)";
const activeToken="EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=g.site_id AND t.overlay_id='main' AND t.token_hash=g.token_hash AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?)";
const currentConnection="c.status='connected' AND c.refresh_lock_token IS NULL AND length(c.access_token_ciphertext)>0 AND length(c.access_token_iv)>0 AND CAST(strftime('%s',c.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')";
/** Caller must use the existing bounded overlay read allowance, never expose as
 * a standalone token endpoint. No user/connection/session/token identifier
 * escapes this capability-specific projection. */
export async function readSubathonOBSProjection(env:Env,site:string,request:Request){
 if(!subathonOBSReady(env,site)||request.method!=="GET")return null;
 try{
  const u=new URL(request.url),host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
  if(u.protocol!=="https:"||u.pathname!=="/api/public/chatbot-overlay"||u.search||request.headers.get("Origin")!==null&&request.headers.get("Origin")!==u.origin||!host||host.siteId!==site||resolved?.siteId!==site||!["same-origin","none",null].includes(request.headers.get("Sec-Fetch-Site")))return null;
  const raw=/^Bearer (cbov1_[0-9a-f]{64})$/iu.exec(request.headers.get("Authorization")??"")?.[1],token=await hashChatbotOverlayToken(raw);if(!token||!hex.test(token))return null;
  const schemas=await readSubathonOBSSchemas(env);if(!schemas)return null;const sf=quizSchemaFence(schemas),now=Date.now();
  const prior=await env.DB.prepare("SELECT g.version,g.actor_id,g.actor_session_hash,g.actor_origin FROM community_subathon_obs_grants g WHERE g.site_id=? AND "+latest+" AND g.state='prepared' AND g.token_hash=? AND g.actor_origin=? AND g.recorded_at_ms<=? AND g.expires_at_ms>? AND "+activeToken+" AND "+sf.sql).bind(site,token,u.origin,now,now,now,...sf.args).first<ActorRow>();
  if(!prior||prior.actor_origin!==u.origin||typeof prior.actor_id!=="string"||!prior.actor_id||typeof prior.actor_session_hash!=="string"||!prior.actor_session_hash)return null;
  const actor:ManagedLifecycleActor={userId:prior.actor_id,sessionHash:prior.actor_session_hash,host:{...host,origin:u.origin}},fresh=Date.now();
  if(fresh<now||!subathonOBSReady(env,site))return null;
  const f=managedLifecycleRequestFence(env,site,actor,fresh);
  const row=await env.DB.prepare(`SELECT g.version AS grant_version,g.state AS grant_state,g.start_version,g.recorded_at_ms AS grant_recorded_ms,g.expires_at_ms AS grant_expires_ms,
    (SELECT t.expires_at_ms FROM chatbot_overlay_tokens t WHERE t.site_id=g.site_id AND t.overlay_id='main' AND t.token_hash=g.token_hash AND t.enabled=1 AND t.revoked_at_ms IS NULL) AS current_token_expiry,
    (SELECT max(s.version) FROM community_subathon_clock_events s WHERE s.site_id=g.site_id AND s.connection_id=g.connection_id AND s.channel_generation=g.channel_generation AND s.channel_id=g.channel_id AND s.action='start') AS current_start_version,
    e.version,e.state,e.cap_ms,e.allocated_ms,e.remaining_ms,e.recorded_at_ms,e.deadline_ms
    FROM community_subathon_obs_grants g JOIN site_twitch_connections c ON c.site_id=g.site_id AND c.id=g.connection_id AND c.broadcaster_id=g.channel_id
    JOIN twitch_managed_channel_generations k ON k.site_id=g.site_id AND k.connection_id=g.connection_id AND k.generation=g.channel_generation
    JOIN community_subathon_clock_events e ON e.site_id=g.site_id AND e.connection_id=g.connection_id AND e.channel_generation=g.channel_generation AND e.channel_id=g.channel_id AND e.version=(SELECT max(p.version) FROM community_subathon_clock_events p WHERE p.site_id=g.site_id AND p.connection_id=g.connection_id AND p.channel_generation=g.channel_generation)
    WHERE g.site_id=? AND g.version=? AND ${latest} AND g.state='prepared' AND g.token_hash=? AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.recorded_at_ms<=? AND g.expires_at_ms>? AND ${activeToken} AND ${currentConnection} AND ${f.sql} AND ${sf.sql}`).bind(site,prior.version,token,actor.userId,actor.sessionHash,u.origin,fresh,fresh,fresh,Math.ceil(fresh/1000),...f.values,...sf.args).first<ProjectionRow>();
  if(!row)return null;
  const clock={version:row.version,state:row.state,capMs:row.cap_ms,allocatedMs:row.allocated_ms,remainingMs:row.remaining_ms,recordedAtMs:row.recorded_at_ms,deadlineMs:row.deadline_ms};
  if(!validSubathonClock(clock)||!subathonOBSReady(env,site))return null;
  const presented=Date.now(),projection=projectSubathonOBS(clock,{version:row.grant_version,state:row.grant_state,startVersion:row.start_version,recordedAtMs:row.grant_recorded_ms,expiresAtMs:row.grant_expires_ms},row.current_start_version,presented);
  if(!projection||!Number.isSafeInteger(row.current_token_expiry)||row.current_token_expiry<=presented)return null;
  return {...projection,expiresInMs:Math.min(projection.expiresInMs,row.current_token_expiry-presented)};
 }catch{return null;}
}

import {readSubathonClock,subathonContext,subathonDigest} from "./community-subathon-clock-store";
import {validSubathonOBSAction,subathonOBSExpiry,type SubathonOBSAction} from "./community-subathon-obs-model";
type AdminRow={version:number|null;state:"prepared"|"revoked"|null;connection_id:string|null;channel_id:string|null;channel_generation:string|null;start_version:number|null;token_hash:string|null;actor_id:string|null;actor_session_hash:string|null;actor_origin:string|null;expires_at_ms:number|null;current_token_hash:string|null;current_token_expiry:number|null;current_start_version:number|null;current_clock_version:number|null};
function grantView(r:AdminRow,clockVersion:number|null,startVersion:number|null,now:number,actor:ManagedLifecycleActor,target:{connectionId:string;channelId:string;generation:string}){
 const active=!!(r.version&&r.state==="prepared"&&r.expires_at_ms&&r.expires_at_ms>now&&r.token_hash===r.current_token_hash&&r.start_version===startVersion&&r.connection_id===target.connectionId&&r.channel_id===target.channelId&&r.channel_generation===target.generation&&r.actor_id===actor.userId&&r.actor_session_hash===actor.sessionHash&&r.actor_origin===actor.host?.origin);
 return {grant:r.version?{version:r.version,state:r.state,expiresAtMs:r.expires_at_ms,visible:active}:null,tokenReady:typeof r.current_token_hash==="string"&&hex.test(r.current_token_hash),clockVersion,startVersion};
}
async function readAdminSnapshot(env:Env,site:string,actor:ManagedLifecycleActor){
 if(!subathonOBSReady(env,site)||!actor.host||!actor.userId||!actor.sessionHash)return null;
 const clock=await readSubathonClock(env,site,actor);if(clock.code!=="ok")return null;
 const schemas=await readSubathonOBSSchemas(env);if(!schemas)return null;
 const now=Date.now(),f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(schemas),target=clock.target;
 const row=await env.DB.prepare(`SELECT g.version,g.state,g.connection_id,g.channel_id,g.channel_generation,g.start_version,g.token_hash,g.actor_id,g.actor_session_hash,g.actor_origin,g.expires_at_ms,t.token_hash AS current_token_hash,t.expires_at_ms AS current_token_expiry,
  (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id AND e.action='start') AS current_start_version,
  (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id) AS current_clock_version
  FROM site_twitch_connections c JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
  LEFT JOIN community_subathon_obs_grants g ON g.site_id=c.site_id AND ${latest}
  LEFT JOIN chatbot_overlay_tokens t ON t.site_id=c.site_id AND t.overlay_id='main' AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?
  WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND k.generation=? AND ${currentConnection} AND ${f.sql} AND ${sf.sql} LIMIT 2`).bind(now,site,target.connectionId,target.channelId,target.generation,Math.ceil(now/1000),...f.values,...sf.args).all<AdminRow>();
 if(row.results.length!==1)return null;const r=row.results[0];
 if((r.current_clock_version??0)!==(clock.clock?.version??0))return null;
 const origin=actor.host.origin,ctx=await subathonContext(site,actor,target,origin);
 // A token rotation, clock restart or grant mutation invalidates prior consent.
 const context=await subathonDigest(["subathon-obs-admin-v1",ctx,r.current_token_hash,r.current_start_version,r.version]);
 const clockVersion=clock.projection&&clock.projection.state!=="ended"?clock.projection.version:null;
 return {row:r,schemas,clock,target,context,now,view:grantView(r,clockVersion,r.current_start_version,now,actor,target)};
}
export async function readSubathonOBSAdmin(env:Env,site:string,actor:ManagedLifecycleActor){
 if(!subathonOBSReady(env,site))return {code:"disabled"};
 try{const s=await readAdminSnapshot(env,site,actor);return s?{code:"ok",context:s.context,...s.view}:{code:"authorization_or_storage_unavailable"};}catch{return {code:"authorization_or_storage_unavailable"};}
}
export async function mutateSubathonOBSGrant(env:Env,site:string,actor:ManagedLifecycleActor,context:string,action:SubathonOBSAction){
 if(!subathonOBSReady(env,site))return {code:"disabled"};
 if(!actor.host||!validSubathonOBSAction(action)||typeof context!=="string"||!hex.test(context))return {code:"invalid"};
 try{
  const s=await readAdminSnapshot(env,site,actor);
  if(!s||s.context!==context||(s.row.version??0)!==action.expectedVersion)return {code:"conflict"};
  const commit=Date.now();if(commit<s.now||!subathonOBSReady(env,site))return {code:"conflict"};
  const f=managedLifecycleRequestFence(env,site,actor,commit),sf=quizSchemaFence(s.schemas),r=s.row,t=s.target;
  let row: {version:number}|null;
  if(action.action==="prepare"){
   if(s.view.clockVersion!==action.expectedClockVersion||!r.current_start_version||typeof r.current_token_hash!=="string"||!hex.test(r.current_token_hash)||typeof r.current_token_expiry!=="number")return {code:"conflict"};
   const expiry=subathonOBSExpiry(commit,r.current_token_expiry);if(!expiry)return {code:"conflict"};
   row=await env.DB.prepare(`INSERT INTO community_subathon_obs_grants(site_id,version,state,connection_id,channel_id,channel_generation,start_version,token_hash,actor_id,actor_session_hash,actor_origin,request_id,recorded_at_ms,expires_at_ms)
    SELECT c.site_id,?+1,'prepared',c.id,c.broadcaster_id,k.generation,?,?,?,?,?,?,?,? FROM site_twitch_connections c JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
    WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND k.generation=? AND ${currentConnection}
    AND (SELECT max(e.version) FROM community_subathon_clock_events e WHERE e.site_id=c.site_id AND e.connection_id=c.id AND e.channel_generation=k.generation AND e.channel_id=c.broadcaster_id)=?
    AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens z WHERE z.site_id=c.site_id AND z.overlay_id='main' AND z.token_hash=? AND z.enabled=1 AND z.revoked_at_ms IS NULL AND z.expires_at_ms>=?)
    AND coalesce((SELECT max(v.version) FROM community_subathon_obs_grants v WHERE v.site_id=c.site_id),0)=? AND NOT EXISTS(SELECT 1 FROM community_subathon_obs_grants v WHERE v.site_id=c.site_id AND v.request_id=?)
    AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING version`).bind(action.expectedVersion,r.current_start_version,r.current_token_hash,actor.userId,actor.sessionHash,actor.host.origin,action.requestId,commit,expiry,site,t.connectionId,t.channelId,t.generation,Math.ceil(commit/1000),action.expectedClockVersion,r.current_token_hash,expiry,action.expectedVersion,action.requestId,...f.values,...sf.args).first<{version:number}>();
  }else{
   if(r.state!=="prepared"||!r.version)return {code:"conflict"};
   row=await env.DB.prepare(`INSERT INTO community_subathon_obs_grants(site_id,version,state,connection_id,channel_id,channel_generation,start_version,token_hash,actor_id,actor_session_hash,actor_origin,request_id,recorded_at_ms,expires_at_ms)
   SELECT g.site_id,g.version+1,'revoked',g.connection_id,g.channel_id,g.channel_generation,g.start_version,g.token_hash,?,?,?,?,?,g.expires_at_ms
   FROM community_subathon_obs_grants g WHERE g.site_id=? AND g.version=? AND g.state='prepared' AND ${latest} AND NOT EXISTS(SELECT 1 FROM community_subathon_obs_grants v WHERE v.site_id=g.site_id AND v.request_id=?) AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING version`).bind(actor.userId,actor.sessionHash,actor.host.origin,action.requestId,commit,site,action.expectedVersion,action.requestId,...f.values,...sf.args).first<{version:number}>();
  }
  if(!row||row.version!==action.expectedVersion+1)return {code:"conflict"};
  const readback=await readAdminSnapshot(env,site,actor);
  return readback?.row.version===row.version?{code:"ok",context:readback.context,...readback.view}:{code:"unverified"};
 }catch{return {code:"authorization_or_storage_unavailable"};}
}
