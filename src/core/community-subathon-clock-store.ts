import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {quizSchemaFence,type QuizSchemaObject} from "./community-quiz-drafts";
import {nextSubathonClock,projectSubathonClock,validSubathonClock,validSubathonOperation,type SubathonClock,type SubathonOperation} from "./community-subathon-clock";
const profile=[
 ["table","community_subathon_clock_events","6c2377614d4e7203fbf47fd041260f39604844a01133778c903633e1399fe21c"],
 ["index","community_subathon_clock_global_time","f61d08ce6fc1560ba23b2b65d93ba0b2d5f139d11d3e0fe9fb8f68324536c387"],
 ["trigger","community_subathon_clock_guard","ecb732faaf652de8f6eaefb0c79971e11059b8c3fd0e185cd22562b642924615"],
 ["trigger","community_subathon_clock_immutable_delete","33a29ea9e84735ec58d4cc24f4fc8118631717665cd29967df0385307b371bda"],
 ["trigger","community_subathon_clock_immutable_update","2c300ec6fbfd2ab0185de79a0ba0e72dacb35c2e823810738a8ae46ad33d8c70"],
 ["index","community_subathon_clock_site_time","5cf761d1f1dab0fb2b756ca44a0df68a879363655234a89fba3ca688b5648a9a"]
] as const;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{32}$/u,id=/^[1-9][0-9]{0,31}$/u;
const current="t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')";
const cols="e.version,e.state,e.cap_ms,e.allocated_ms,e.remaining_ms,e.recorded_at_ms,e.deadline_ms";
type Target={connectionId:string;channelId:string;generation:string};
type Raw={connection_id:string;channel_id:string;generation:string;version:number|null;state:string|null;cap_ms:number|null;allocated_ms:number|null;remaining_ms:number|null;recorded_at_ms:number|null;deadline_ms:number|null};
type Failure={code:"disabled"|"authorization_changed"|"schema_unavailable"|"storage_unavailable"|"invalid"|"conflict"};
type State={code:"ok";target:Target;clock:SubathonClock|null;projection:ReturnType<typeof projectSubathonClock>};
export type SubathonState=State|Failure;
const fail=(code:Failure["code"]):Failure=>({code});
export const subathonReady=(env:Env,site:string)=>managedTenantRuntimeAllowed(env,site)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_SUBATHON_CLOCK_READY==="enabled";
export async function subathonDigest(value:unknown){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function readSubathonClockSchema(env:Env){
 try{
 const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();
 if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string")return null;
 const h=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS","")))),b=>b.toString(16).padStart(2,"0")).join("");if(h!==p[2])return null;}
 return r.results;
 }catch{return null;}
}
function targetOf(r:Raw):Target|null{
 return typeof r.connection_id==="string"&&r.connection_id.length>=1&&r.connection_id.length<=128&&typeof r.channel_id==="string"&&id.test(r.channel_id)&&typeof r.generation==="string"&&hex.test(r.generation)?{connectionId:r.connection_id,channelId:r.channel_id,generation:r.generation}:null;
}
function clockOf(r:Raw):SubathonClock|null{
 const s={version:r.version,state:r.state,capMs:r.cap_ms,allocatedMs:r.allocated_ms,remainingMs:r.remaining_ms,recordedAtMs:r.recorded_at_ms,deadlineMs:r.deadline_ms};return validSubathonClock(s)?s:null;
}
export async function readSubathonClock(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<SubathonState>{
 if(!subathonReady(env,site))return fail("disabled");
 if(!actor.host||!actor.userId||!actor.sessionHash)return fail("authorization_changed");
 try{const s=await readSubathonClockSchema(env);if(!s)return fail("schema_unavailable");const f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(s);
 const q=await env.DB.prepare(`SELECT t.id AS connection_id,t.broadcaster_id AS channel_id,g.generation,${cols} FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id LEFT JOIN community_subathon_clock_events e ON e.site_id=t.site_id AND e.connection_id=t.id AND e.channel_generation=g.generation AND e.channel_id=t.broadcaster_id AND e.version=(SELECT max(p.version) FROM community_subathon_clock_events p WHERE p.site_id=t.site_id AND p.connection_id=t.id AND p.channel_generation=g.generation) WHERE t.site_id=? AND ${current} AND ${f.sql} AND ${sf.sql} LIMIT 2`).bind(site,Math.ceil(now/1000),...f.values,...sf.args).all<Raw>();
 if(q.results.length!==1)return fail("authorization_changed");const r=q.results[0],target=targetOf(r);if(!target)return fail("storage_unavailable");
 if(r.version===null)return {code:"ok",target,clock:null,projection:null};
 const clock=clockOf(r),projection=clock?projectSubathonClock(clock,now):null;if(!clock||!projection)return fail("storage_unavailable");return {code:"ok",target,clock,projection};
 }catch{return fail("storage_unavailable");}
}
export const subathonContext=(site:string,actor:ManagedLifecycleActor,target:Target,origin:string)=>subathonDigest(["subathon-private-clock-v1",site,actor.userId,actor.sessionHash,origin,target.connectionId,target.channelId,target.generation]);
export async function mutateSubathonClock(env:Env,site:string,actor:ManagedLifecycleActor,target:Target,requestId:string,action:SubathonOperation):Promise<SubathonState>{
 if(!subathonReady(env,site))return fail("disabled");
 if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!uuid.test(requestId)||!validSubathonOperation(action))return fail("invalid");
 try{
 const prior=await readSubathonClock(env,site,actor);if(prior.code!=="ok")return prior;
 if(prior.target.connectionId!==target.connectionId||prior.target.channelId!==target.channelId||prior.target.generation!==target.generation)return fail("conflict");
 const s=await readSubathonClockSchema(env);if(!s)return fail("schema_unavailable");
 const now=Date.now(),next=nextSubathonClock(prior.clock,action,now);if(!next||!subathonReady(env,site))return fail("conflict");
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(s);
 const q=await env.DB.prepare(`INSERT INTO community_subathon_clock_events(site_id,connection_id,channel_id,channel_generation,request_id,actor_id,version,action,delta_ms,state,cap_ms,allocated_ms,remaining_ms,recorded_at_ms,deadline_ms) SELECT ?,t.id,t.broadcaster_id,g.generation,?,?,?,?,?,?,?,?,?,?,? FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=? AND t.id=? AND t.broadcaster_id=? AND g.generation=? AND ${current} AND ${f.sql} AND ${sf.sql} AND COALESCE((SELECT max(p.version) FROM community_subathon_clock_events p WHERE p.site_id=t.site_id AND p.connection_id=t.id AND p.channel_generation=g.generation),0)=? AND NOT EXISTS(SELECT 1 FROM community_subathon_clock_events WHERE site_id=? AND request_id=?) ON CONFLICT DO NOTHING RETURNING version,state,cap_ms,allocated_ms,remaining_ms,recorded_at_ms,deadline_ms`).bind(site,requestId,actor.userId,next.version,action.action,action.action==="adjust"?action.deltaSeconds*1000:null,next.state,next.capMs,next.allocatedMs,next.remainingMs,next.recordedAtMs,next.deadlineMs,site,target.connectionId,target.channelId,target.generation,Math.ceil(now/1000),...f.values,...sf.args,action.expectedVersion,site,requestId).first<Raw>();
 if(!q)return fail("conflict");const clock=clockOf(q),projection=clock?projectSubathonClock(clock,now):null;
 if(!clock||!projection)return fail("storage_unavailable");return {code:"ok",target,clock,projection};
 }catch{return fail("storage_unavailable");}
}

export type SubathonHistoryRow={version:number;action:"start"|"pause"|"resume"|"adjust"|"end";state:SubathonClock["state"];remainingMs:number;allocatedMs:number;capMs:number;recordedAtMs:number;deltaSeconds:number|null};
export type SubathonHistoryResult={code:"ok";target:Target;version:number;history:SubathonHistoryRow[]}|Failure;
export async function readSubathonHistory(env:Env,site:string,actor:ManagedLifecycleActor):Promise<SubathonHistoryResult>{
 const state=await readSubathonClock(env,site,actor);if(state.code!=="ok")return state;
 try{
 const s=await readSubathonClockSchema(env);if(!s)return fail("schema_unavailable");
 const now=Date.now(),f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(s),target=state.target;
 const q=await env.DB.prepare(`SELECT ${cols},e.action,e.delta_ms FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id LEFT JOIN community_subathon_clock_events e ON e.site_id=t.site_id AND e.connection_id=t.id AND e.channel_generation=g.generation AND e.channel_id=t.broadcaster_id WHERE t.site_id=? AND t.id=? AND t.broadcaster_id=? AND g.generation=? AND ${current} AND ${f.sql} AND ${sf.sql} ORDER BY e.version DESC LIMIT 20`).bind(site,target.connectionId,target.channelId,target.generation,Math.ceil(now/1000),...f.values,...sf.args).all<Raw&{action:SubathonHistoryRow["action"]|null;delta_ms:number|null}>();
 if(!q.results.length)return fail("authorization_changed");
 const latest=state.clock?.version??0;
 if(q.results.length===1&&q.results[0].version===null){if(latest!==0)return fail("conflict");return {code:"ok",target,version:0,history:[]};}
 const history:SubathonHistoryRow[]=[];
 for(let i=0;i<q.results.length;i++){
  const r=q.results[i],c=clockOf(r);if(!c||c.version!==latest-i||c.recordedAtMs>now||!r.action||!["start","pause","resume","adjust","end"].includes(r.action))return fail("storage_unavailable");
  if(r.action==="adjust"?(typeof r.delta_ms!=="number"||!Number.isSafeInteger(r.delta_ms)||r.delta_ms===0||Math.abs(r.delta_ms)>3600000||r.delta_ms%1000!==0):r.delta_ms!==null)return fail("storage_unavailable");
  history.push({version:c.version,action:r.action,state:c.state,remainingMs:c.remainingMs,allocatedMs:c.allocatedMs,capMs:c.capMs,recordedAtMs:c.recordedAtMs,deltaSeconds:r.delta_ms===null?null:r.delta_ms/1000});
 }
 if(history.length!==Math.min(20,latest))return fail("conflict");
 return {code:"ok",target,version:latest,history};
 }catch{return fail("storage_unavailable");}
}
