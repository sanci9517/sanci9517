/** Explicit private admission consent for future reviewed TTS candidates.
 * Does not queue, speak, debit points or call a provider. */
import type {Env} from "../types/env";
import {ttsDraftReady,readTtsDraft,readTtsDraftSchemas,type TtsDraftProfile} from "./community-tts-draft";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {requestHostSiteBinding} from "./site-domain";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
export type TtsAdmissionAction={action:"admit";expectedVersion:number;draftVersion:number;requestNonce:string;reviewConfirmed:true}|{action:"revoke";expectedVersion:number;requestNonce:string};
export function validTtsAdmissionAction(v:unknown):v is TtsAdmissionAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as TtsAdmissionAction;if(typeof a.requestNonce!=="string"||!uuid.test(a.requestNonce)||!int(a.expectedVersion,0,999))return false;const k=Object.keys(v).sort().join(",");return a.action==="admit"?k==="action,draftVersion,expectedVersion,requestNonce,reviewConfirmed"&&int(a.draftVersion,1,1000)&&a.reviewConfirmed===true:a.action==="revoke"&&k==="action,expectedVersion,requestNonce"&&a.expectedVersion>0;
}
/** There is no signed reward/event/ordinary-chat ingestion or authoritative
 * level yet. A draft can describe future sources but cannot confer consent. */
export function ttsAdmissionBlock(p:TtsDraftProfile):"source_unavailable"|"level_unavailable"|null{
 return p.sources.length!==1||p.sources[0]!=="command"?"source_unavailable":p.minLevel!==0?"level_unavailable":null;
}
export const ttsAdmissionReady=(env:Env,site:string)=>ttsDraftReady(env,site)&&env.CREATOR_TTS_ADMISSION_READY==="enabled";
const profile=[
 ["index","community_tts_admission_global_time","13ae3f2da0ae91719db4b9f83b98327c80d40a5d0f2f86f54e5076af0e3b3f2f"],
 ["table","community_tts_admission_grants","6bc9634acffd6b2f8e96773aa73bfc7c84edc74ef02e5538244c04889f1adf6e"],
 ["trigger","community_tts_admission_guard","2dc2c1f2e853c6f0299f3976cf3f3e579a217598cd1e1c58447f97b95dc5a1f1"],
 ["trigger","community_tts_admission_immutable_delete","cdb73c9947969d873c070166bf7680e0ab907f1939cd9ed1d4c7d25a78736316"],
 ["trigger","community_tts_admission_immutable_update","f1575e8474e7ee50b5dd73ee1e5996c340beb2442d4bfb4512ff8bb41c60773a"],
 ["index","community_tts_admission_site_time","b59732139f05e50b51a112320a6859515f9af8c17c76f6bc4da969b2f8762710"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readTtsAdmissionSchemas(env:Env){try{const base=await readTtsDraftSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
type Grant={version:number;draft_version:number;state:"admitted"|"revoked";actor_id:string;actor_session_hash:string;actor_origin:string;recorded_at_ms:number;expires_at_ms:number};
const cols="version,draft_version,state,actor_id,actor_session_hash,actor_origin,recorded_at_ms,expires_at_ms";
const latest="g.version=(SELECT max(x.version) FROM community_tts_admission_grants x WHERE x.site_id=g.site_id)";
const valid=(g:Grant)=>int(g.version,1,1000)&&int(g.draft_version,1,1000)&&["admitted","revoked"].includes(g.state)&&typeof g.actor_id==="string"&&typeof g.actor_session_hash==="string"&&typeof g.actor_origin==="string"&&int(g.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)&&int(g.expires_at_ms,0,Number.MAX_SAFE_INTEGER);
const view=(g:Grant|null,active:boolean)=>g?{version:g.version,draftVersion:g.draft_version,state:g.state,expiresAtMs:g.expires_at_ms,active}:null;
async function current(env:Env,site:string,s:QuizSchemaObject[],now:number,a?:ManagedLifecycleActor){const sf=sfence(s),f=a?managedLifecycleRequestFence(env,site,a,now):{sql:"1",values:[] as string[]};return env.DB.prepare("SELECT "+cols+" FROM community_tts_admission_grants g WHERE g.site_id=? AND "+latest+" AND "+f.sql+" AND "+sf.sql).bind(site,...f.values,...sf.args).first<Grant>();}
export async function readTtsAdmissionAdmin(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!ttsAdmissionReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await readTtsAdmissionSchemas(env);if(!s)return {code:"schema_unavailable"};const old=await current(env,site,s,now,a),d=await readTtsDraft(env,site,a,now);if(old&&!valid(old)||d.code!=="ok")return {code:"storage_unavailable"};const draft=d.draft,admissionBlock=draft?.bindingCurrent?ttsAdmissionBlock(draft.profile):null,eligible=draft?.bindingCurrent&&!admissionBlock?draft.version:null;
 return {code:"ok",grant:view(old,!!(old&&old.state==="admitted"&&old.expires_at_ms>now&&old.draft_version===eligible&&old.actor_id===a.userId&&old.actor_session_hash===a.sessionHash&&old.actor_origin===a.host.origin)),eligibleDraftVersion:eligible,admissionBlock,profile:eligible?draft!.profile:null};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateTtsAdmission(env:Env,site:string,a:ManagedLifecycleActor,action:TtsAdmissionAction,now=Date.now()){
 if(!ttsAdmissionReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||a.userId.length>128||!a.sessionHash||a.sessionHash.length>128||!validTtsAdmissionAction(action))return {code:"invalid"};
 try{const s=await readTtsAdmissionSchemas(env);if(!s)return {code:"schema_unavailable"};const old=await current(env,site,s,now,a);if(old&&!valid(old)||(old?.version??0)!==action.expectedVersion)return {code:"conflict"};let draftVersion:number,expiry:number,state:Grant["state"];
 if(action.action==="admit"){const d=await readTtsDraft(env,site,a,now);if(d.code!=="ok"||!d.draft?.bindingCurrent||d.draft.version!==action.draftVersion||ttsAdmissionBlock(d.draft.profile)!==null)return {code:"conflict"};draftVersion=action.draftVersion;now=Math.max(now,Date.now());expiry=now+43200000;state="admitted";}
 else{if(!old||old.state!=="admitted")return {code:"conflict"};draftVersion=old.draft_version;expiry=old.expires_at_ms;state="revoked";}
 const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s),row=await env.DB.prepare(`INSERT INTO community_tts_admission_grants(site_id,version,draft_version,state,actor_id,actor_session_hash,actor_origin,request_nonce,recorded_at_ms,expires_at_ms) SELECT ?,?+1,?,?,?,?,?,?,?,? WHERE coalesce((SELECT max(version) FROM community_tts_admission_grants WHERE site_id=?),0)=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(site,action.expectedVersion,draftVersion,state,a.userId,a.sessionHash,a.host.origin,action.requestNonce,now,expiry,site,action.expectedVersion,...f.values,...sf.args).first<Grant>();if(!row||!valid(row)||row.version!==action.expectedVersion+1)return {code:"conflict"};return {code:"ok",grant:view(row,action.action==="admit")};
 }catch{return {code:"storage_unavailable"};}
}
/** Internal future signed event admission. The original owner/admin session,
 * exact current profile and channel generation must still hold. */
export async function readPermittedTtsAdmission(env:Env,site:string,channelId:string,now=Date.now()){
 if(!ttsAdmissionReady(env,site)||!(/^[1-9]\d{0,31}$/u.test(channelId)))return null;
 try{const s=await readTtsAdmissionSchemas(env);if(!s)return null;const g=await current(env,site,s,now);if(!g||!valid(g)||g.state!=="admitted"||g.recorded_at_ms>now||g.expires_at_ms<=now||g.expires_at_ms!==g.recorded_at_ms+43200000)return null;
 const u=new URL(g.actor_origin);if(u.protocol!=="https:"||u.origin!==g.actor_origin)return null;const h=requestHostSiteBinding(new Request(u),env);if(!h||h.siteId!==site)return null;const a:ManagedLifecycleActor={userId:g.actor_id,sessionHash:g.actor_session_hash,host:{...h,origin:u.origin}};
 const d=await readTtsDraft(env,site,a,now);if(d.code!=="ok"||!d.draft?.bindingCurrent||d.draft.version!==g.draft_version||ttsAdmissionBlock(d.draft.profile)!==null)return null;
 const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);const b=await env.DB.prepare(`SELECT d.connection_id,d.channel_generation FROM community_tts_profile_drafts d JOIN community_tts_admission_grants g ON g.site_id=d.site_id AND g.draft_version=d.version JOIN site_twitch_connections t ON t.site_id=d.site_id AND t.id=d.connection_id AND t.broadcaster_id=d.channel_id JOIN twitch_managed_channel_generations c ON c.site_id=d.site_id AND c.connection_id=t.id AND c.generation=d.channel_generation WHERE d.site_id=? AND d.channel_id=? AND d.version=? AND g.version=? AND g.state='admitted' AND g.expires_at_ms>? AND ${latest} AND d.version=(SELECT max(x.version) FROM community_tts_profile_drafts x WHERE x.site_id=d.site_id) AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot') AND ${f.sql} AND ${sf.sql}`).bind(site,channelId,g.draft_version,g.version,now,Math.ceil(now/1000),...f.values,...sf.args).first<{connection_id:string;channel_generation:string}>();if(!b)return null;
 return {version:g.version,draftVersion:g.draft_version,expiresAtMs:g.expires_at_ms,profile:d.draft.profile,connectionId:b.connection_id,channelGeneration:b.channel_generation,actor:a};
 }catch{return null;}
}
