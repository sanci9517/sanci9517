/** Exact explicit desired OBS transport, not evidence of actual playback. */
import type {Env} from "../types/env";
import {mediaOBSReady,readMediaOBSSchemas,readMediaOBSAdmin,readPermittedOBSMedia} from "./community-media-obs-grant";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
type Action="start"|"pause"|"resume"|"stop"|"skip"|"volume";
type State="playing"|"paused"|"stopped";
export type MediaTransportAction={action:"start"|"volume";obsVersion:number;expectedVersion:number;requestNonce:string;volume:number}|{action:"pause"|"resume"|"stop"|"skip";obsVersion:number;expectedVersion:number;requestNonce:string};
export function validMediaTransportAction(v:unknown):v is MediaTransportAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as MediaTransportAction;if(typeof a.requestNonce!=="string"||!uuid.test(a.requestNonce)||!int(a.expectedVersion,0,999)||!int(a.obsVersion,1,1000))return false;
 const k=Object.keys(v).sort().join(",");return a.action==="start"||a.action==="volume"?k==="action,expectedVersion,obsVersion,requestNonce,volume"&&int(a.volume,0,100):["pause","resume","stop","skip"].includes(a.action)&&k==="action,expectedVersion,obsVersion,requestNonce"&&a.expectedVersion>0;
}
export const mediaTransportReady=(env:Env,site:string)=>mediaOBSReady(env,site)&&env.CREATOR_MEDIA_OBS_TRANSPORT_READY==="enabled";
const profile=[
 ["table","community_media_obs_transport","d636060943219c16ad61cb2b9e0d09b4932e2ae96052990a7c7d5045968ae631"],
 ["index","community_media_transport_global_time","e246940e92b9523d28bdf57c193eb365bf74883e8df00fa5ae10fd14942bed47"],
 ["trigger","community_media_transport_guard","5269dd0c8424c12c295609c5132c5122e5dec1c1ea0251c336086fe20778a608"],
 ["trigger","community_media_transport_immutable_delete","97913eb3d7d0c77665cb7c3cc783e49241a5081cb18817a270f6df070cc5c1b0"],
 ["trigger","community_media_transport_immutable_update","6288437ff82bf76f39ea1738a2c7148e28a9f5084a31cc0d7ffeb7963c9c54d4"],
 ["index","community_media_transport_site_time","098ca6f57d49f9ad1281f5f5108a758929cbeff7a8a0f705a8882afdb6002d79"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readMediaTransportSchemas(env:Env){
 try{const base=await readMediaOBSSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
type Row={version:number;obs_version:number;action:Action;state:State;position_ms:number;volume:number;recorded_at_ms:number};
const cols="version,obs_version,action,state,position_ms,volume,recorded_at_ms";
const latest="t.version=(SELECT max(x.version) FROM community_media_obs_transport x WHERE x.site_id=t.site_id)";
const valid=(r:Row,now:number)=>int(r.version,1,1000)&&int(r.obs_version,1,1000)&&["start","pause","resume","stop","skip","volume"].includes(r.action)&&["playing","paused","stopped"].includes(r.state)&&int(r.position_ms,0,600000)&&int(r.volume,0,100)&&int(r.recorded_at_ms,0,now);
const position=(r:Row,now:number)=>r.state==="playing"?Math.min(600000,r.position_ms+Math.max(0,now-r.recorded_at_ms)):r.position_ms;
function project(r:Row|null,now:number){return r?{version:r.version,obsVersion:r.obs_version,state:r.state,positionMs:position(r,now),volume:r.volume}:null;}
async function current(env:Env,site:string,a:ManagedLifecycleActor,now:number,s:QuizSchemaObject[]){const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);return env.DB.prepare("SELECT "+cols+" FROM community_media_obs_transport t WHERE t.site_id=? AND "+latest+" AND "+f.sql+" AND "+sf.sql).bind(site,...f.values,...sf.args).first<Row>();}
export async function readMediaTransport(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!mediaTransportReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await readMediaTransportSchemas(env);if(!s)return {code:"schema_unavailable"};const old=await current(env,site,a,now,s),obs=await readMediaOBSAdmin(env,site,a,now);if(old&&!valid(old,now)||obs.code!=="ok")return {code:"storage_unavailable"};
 return {code:"ok",transport:project(old,now),eligibleVersion:obs.grant?.visible?obs.grant.version:null};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateMediaTransport(env:Env,site:string,a:ManagedLifecycleActor,action:MediaTransportAction,now=Date.now()){
 if(!mediaTransportReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||a.userId.length>128||!a.sessionHash||!validMediaTransportAction(action)||!int(now,0,Number.MAX_SAFE_INTEGER-600000))return {code:"invalid"};
 try{const s=await readMediaTransportSchemas(env);if(!s)return {code:"schema_unavailable"};const old=await current(env,site,a,now,s);if(old&&!valid(old,now)||(old?.version??0)!==action.expectedVersion)return {code:"conflict"};
 const stopping=action.action==="stop"||action.action==="skip";let eligible:number|null=null;
 if(!stopping){const obs=await readMediaOBSAdmin(env,site,a,now);eligible=obs.code==="ok"&&obs.grant?.visible?obs.grant.version:null;if(eligible!==action.obsVersion)return {code:"conflict"};}
 const commit=Date.now();if(commit<now||!mediaTransportReady(env,site))return {code:"conflict"};let nextState:State,nextPos:number,nextVolume:number;
 if(action.action==="start"){if(old&&old.obs_version===action.obsVersion&&old.state!=="stopped")return {code:"conflict"};nextState="playing";nextPos=0;nextVolume=action.volume;}
 else{if(!old||old.obs_version!==action.obsVersion||old.state==="stopped")return {code:"conflict"};nextVolume=action.action==="volume"?action.volume:old.volume;nextPos=stopping?0:position(old,commit);
 if(action.action==="pause"){if(old.state!=="playing")return {code:"conflict"};nextState="paused";}
 else if(action.action==="resume"){if(old.state!=="paused"||nextPos>=600000)return {code:"conflict"};nextState="playing";}
 else if(stopping)nextState="stopped";else nextState=old.state;
 }
 const f=managedLifecycleRequestFence(env,site,a,commit),sf=sfence(s);
 const out=await env.DB.prepare(`INSERT INTO community_media_obs_transport(site_id,version,obs_version,action,state,position_ms,volume,actor_id,request_nonce,recorded_at_ms) SELECT ?,?+1,?,?,?,?,?,?,?,? WHERE coalesce((SELECT max(version) FROM community_media_obs_transport WHERE site_id=?),0)=? AND ${f.sql} AND ${sf.sql} ${stopping?"":"AND EXISTS(SELECT 1 FROM community_media_obs_grants g WHERE g.site_id=? AND g.version=? AND g.state='prepared' AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.expires_at_ms>?)"} ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(site,action.expectedVersion,action.obsVersion,action.action,nextState,nextPos,nextVolume,a.userId,action.requestNonce,commit,site,action.expectedVersion,...f.values,...sf.args,...(stopping?[]:[site,action.obsVersion,a.userId,a.sessionHash,a.host.origin,commit])).first<Row>();
 if(!out||!valid(out,commit))return {code:"conflict"};return {code:"ok",transport:project(out,commit)};
 }catch{return {code:"storage_unavailable"};}
}
/** Only the existing authenticated OBS route may read desired transport. */
export async function readMediaOBSState(env:Env,site:string,request:Request,now=Date.now(),streamReady=false){
 const g=await readPermittedOBSMedia(env,site,request,now);if(!g)return null;
 if(!mediaTransportReady(env,site))return {state:"prepared",version:g.obsVersion,expiresInMs:Math.min(15000,g.expiresAtMs-now)};
 try{const s=await readMediaTransportSchemas(env);if(!s)return null;const t=await current(env,site,g.actor,now,s);if(!t||!valid(t,now)||t.obs_version!==g.obsVersion||t.state==="stopped")return {state:"prepared",version:g.obsVersion,expiresInMs:Math.min(7000,g.expiresAtMs-now)};
 return {state:t.state,version:g.obsVersion,transportVersion:t.version,positionMs:position(t,now),volume:t.volume,mediaKind:g.asset.mime==="video/webm"?"video":"audio",...(streamReady?{streamReady:true,action:t.action}:{}),expiresInMs:Math.min(7000,g.expiresAtMs-now)};
 }catch{return null;}
}
