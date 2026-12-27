/** Exact desired pause/resume of a claimed short-lived grant. No replay. */
import type {Env} from "../types/env";
import {ttsSpeechGrantReady,readTtsSpeechGrantAdmin} from "./community-tts-speech-grant";
import {readTtsSpeechClaimSchemas} from "./community-tts-speech-claim";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
type State="playing"|"paused";
export type TtsTransportAction={action:"pause"|"resume";grantId:string;grantVersion:number;expectedVersion:number;requestNonce:string};
export const validTtsTransportAction=(v:unknown):v is TtsTransportAction=>{if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).sort().join(",")!=="action,expectedVersion,grantId,grantVersion,requestNonce")return false;const a=v as TtsTransportAction;return ["pause","resume"].includes(a.action)&&typeof a.grantId==="string"&&uuid.test(a.grantId)&&int(a.grantVersion,1,1000)&&int(a.expectedVersion,0,19)&&typeof a.requestNonce==="string"&&uuid.test(a.requestNonce);};
export const ttsTransportReady=(env:Env,site:string)=>ttsSpeechGrantReady(env,site)&&env.CREATOR_TTS_SPEECH_CLAIM_READY==="enabled"&&env.CREATOR_TTS_SPEECH_TRANSPORT_READY==="enabled";
const profile=[
 ["table","community_tts_speech_transport","69c5e40aec8b919b63399f0cd3dbf0c5cce6a4d10ee4cc038da6bafc12ecb3dc"],
 ["index","community_tts_transport_global_time","e840e914183f07bb11aabf2f19fc2a65cddac3e4c6575c562eea9c02d54276c9"],
 ["trigger","community_tts_transport_guard","f24787b207729216268112bc855957a68da117122203d10c12e4425b448e5a74"],
 ["trigger","community_tts_transport_immutable_delete","158faade7c3aaa9be130bc6b6980385bc1a54da7ba784838dfda616add2238ae"],
 ["trigger","community_tts_transport_immutable_update","9d0bc641371b9db8cf4c65c3a843eee1e1e2175b5e6dd964311c3bbf9424513c"],
 ["index","community_tts_transport_site_time","70c20590d218aab2bac16e246a3db2193c6aabb6a547f1f99d8e4bec69ab6176"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readTtsTransportSchemas(env:Env){try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
export type TtsTransportState={transportVersion:number;desiredState:State};
export async function readTtsTransportState(env:Env,site:string,grantId:string,grantVersion:number,schemas:QuizSchemaObject[]):Promise<TtsTransportState|null>{
 try{const sf=sfence(schemas),q=await env.DB.prepare(`SELECT coalesce((SELECT version FROM community_tts_speech_transport WHERE site_id=? AND grant_id=? AND grant_version=? ORDER BY version DESC LIMIT 1),0) AS version, coalesce((SELECT state FROM community_tts_speech_transport WHERE site_id=? AND grant_id=? AND grant_version=? ORDER BY version DESC LIMIT 1),'playing') AS state WHERE ${sf.sql}`).bind(site,grantId,grantVersion,site,grantId,grantVersion,...sf.args).first<{version:number;state:State}>();if(!q||!int(q.version,0,20)||!["playing","paused"].includes(q.state)||q.version%2===0&&q.state!=="playing"||q.version%2===1&&q.state!=="paused")return null;return {transportVersion:q.version,desiredState:q.state};}catch{return null;}
}
async function current(env:Env,site:string,a:ManagedLifecycleActor,now:number,s:QuizSchemaObject[]){
 const d=await readTtsSpeechGrantAdmin(env,site,a,now),g=d.grant;if(d.code!=="ok")return {code:"storage_unavailable" as const};
 if(!g?.active||g.state!=="prepared"||g.expiresAtMs<=now)return {code:"ok" as const,transport:null};
 const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s),claimed=await env.DB.prepare(`SELECT 1 AS claimed FROM community_tts_speech_claims c JOIN community_tts_speech_grants g ON g.site_id=c.site_id AND g.version=c.grant_version AND g.grant_id=c.grant_id WHERE c.site_id=? AND c.grant_id=? AND c.grant_version=? AND g.state='prepared' AND g.expires_at_ms>? AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.version=(SELECT max(x.version) FROM community_tts_speech_grants x WHERE x.site_id=g.site_id) AND ${f.sql} AND ${sf.sql}`).bind(site,g.grantId,g.version,now,a.userId,a.sessionHash,a.host!.origin,...f.values,...sf.args).first<{claimed:number}>();
 if(!claimed)return {code:"ok" as const,transport:null};
 const state=await readTtsTransportState(env,site,g.grantId,g.version,s);return state?{code:"ok" as const,transport:{grantId:g.grantId,grantVersion:g.version,expiresAtMs:g.expiresAtMs,...state}}:{code:"storage_unavailable" as const};
}
export async function readTtsTransportAdmin(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!ttsTransportReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const p=await readTtsSpeechClaimSchemas(env),s=await readTtsTransportSchemas(env);if(!p||!s)return {code:"schema_unavailable"};return await current(env,site,a,now,[...p,...s]);}catch{return {code:"storage_unavailable"};}
}
export async function mutateTtsTransport(env:Env,site:string,a:ManagedLifecycleActor,action:TtsTransportAction,now=Date.now()){
 if(!ttsTransportReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash||!validTtsTransportAction(action))return {code:"invalid"};
 try{const p=await readTtsSpeechClaimSchemas(env),s=await readTtsTransportSchemas(env);if(!p||!s)return {code:"schema_unavailable"};const schemas=[...p,...s];const d=await current(env,site,a,now,schemas),g=d.transport;
 if(d.code!=="ok"||!g||g.grantId!==action.grantId||g.grantVersion!==action.grantVersion||g.transportVersion!==action.expectedVersion||g.desiredState===(action.action==="pause"?"paused":"playing"))return {code:"conflict"};
 const commit=Math.max(now,Date.now());if(commit>=g.expiresAtMs||!ttsTransportReady(env,site))return {code:"conflict"};const f=managedLifecycleRequestFence(env,site,a,commit),sf=sfence(schemas),state=action.action==="pause"?"paused":"playing";
 const q=await env.DB.prepare(`INSERT INTO community_tts_speech_transport(site_id,grant_version,grant_id,version,state,actor_id,request_nonce,recorded_at_ms) SELECT ?,?,?,?+1,?,?,?,? WHERE ${f.sql} AND ${sf.sql} AND coalesce((SELECT max(v.version) FROM community_tts_speech_transport v WHERE v.site_id=? AND v.grant_id=?),0)=? AND EXISTS(SELECT 1 FROM community_tts_speech_grants g JOIN community_tts_speech_claims c ON c.site_id=g.site_id AND c.grant_id=g.grant_id AND c.grant_version=g.version WHERE g.site_id=? AND g.version=? AND g.grant_id=? AND g.state='prepared' AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.expires_at_ms>? AND g.version=(SELECT max(x.version) FROM community_tts_speech_grants x WHERE x.site_id=g.site_id)) ON CONFLICT DO NOTHING RETURNING version,state`).bind(site,g.grantVersion,g.grantId,g.transportVersion,state,a.userId,action.requestNonce,commit,...f.values,...sf.args,site,g.grantId,g.transportVersion,site,g.grantVersion,g.grantId,a.userId,a.sessionHash,a.host.origin,commit).first<{version:number;state:State}>();
 return q?.version===g.transportVersion+1&&q.state===state?{code:"ok",transport:{...g,transportVersion:q.version,desiredState:state}}:{code:"conflict"};
 }catch{return {code:"storage_unavailable"};}
}
