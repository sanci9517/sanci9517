/** Private TTS profile planning. No activation, voice selection or speech. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const sourceNames=["command","reward","event","chat"] as const,roles=["viewer","owner","moderator","subscriber","vip","founder"] as const,locales=["hu-HU","en-US","de-DE","uk-UA"] as const;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
const clean=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=min&&[...v].length<=max&&!/[\p{C}\p{Zl}\p{Zp}]/u.test(v);
const unique=(v:unknown,allowed:readonly string[],min:number,max:number):v is string[]=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(x=>typeof x==="string"&&allowed.includes(x))&&new Set(v).size===v.length;
const folded=(s:string)=>s.normalize("NFKC").toLocaleLowerCase("hu-HU").replace(/\s+/gu," ");
export type TtsDraftProfile={sources:(typeof sourceNames)[number][];roles:(typeof roles)[number][];locale:(typeof locales)[number];voiceName:string;rate:number;pitch:number;volume:number;maxChars:number;globalCooldownSeconds:number;userCooldownSeconds:number;queueMax:number;minPoints:number;minLevel:number;blockedTerms:string[]};
export const defaultTtsDraft=():TtsDraftProfile=>({sources:[],roles:["owner","moderator"],locale:"hu-HU",voiceName:"",rate:100,pitch:100,volume:35,maxChars:100,globalCooldownSeconds:15,userCooldownSeconds:60,queueMax:5,minPoints:0,minLevel:0,blockedTerms:[]});
export function validTtsDraft(v:unknown):v is TtsDraftProfile{
 const p=v as TtsDraftProfile;if(!exact(v,["sources","roles","locale","voiceName","rate","pitch","volume","maxChars","globalCooldownSeconds","userCooldownSeconds","queueMax","minPoints","minLevel","blockedTerms"]))return false;
 return unique(p.sources,sourceNames,0,4)&&unique(p.roles,roles,1,6)&&locales.includes(p.locale)&&clean(p.voiceName,0,80)&&!/[<>@:/\\]/u.test(p.voiceName)&&integer(p.rate,50,150)&&integer(p.pitch,50,150)&&integer(p.volume,0,100)&&integer(p.maxChars,20,160)&&integer(p.globalCooldownSeconds,5,600)&&integer(p.userCooldownSeconds,10,600)&&integer(p.queueMax,1,20)&&integer(p.minPoints,0,1000000)&&integer(p.minLevel,0,1000)&&Array.isArray(p.blockedTerms)&&p.blockedTerms.length<=20&&p.blockedTerms.every(t=>clean(t,1,40))&&new Set(p.blockedTerms.map(folded)).size===p.blockedTerms.length;
}
/** Conservative source-only filter, not comprehensive moderation. All viewer
 * text still needs explicit review before any future delivery. No URL/SSML,
 * mentions, controls, long digit runs or repeated-character spam. */
export function previewTtsText(raw:unknown,p:TtsDraftProfile):{ok:true;text:string}|{ok:false;reason:"invalid"|"unsafe"|"blocked"}{
 if(!validTtsDraft(p)||typeof raw!=="string"||raw.length>640)return {ok:false,reason:"invalid"};const text=raw.trim().normalize("NFC");if(!clean(text,1,p.maxChars))return {ok:false,reason:"invalid"};
 if(!/^[\p{L}\p{M}\p{N} .,!?:;()'’–…-]+$/u.test(text)||/(?:https?:|www\.|(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}|\d{9,}|(.)\1{6,})/iu.test(text))return {ok:false,reason:"unsafe"};
 const value=folded(text);if(p.blockedTerms.some(x=>value.includes(folded(x))))return {ok:false,reason:"blocked"};return {ok:true,text};
}
export type TtsDraftAction={expectedVersion:number;requestNonce:string;profile:TtsDraftProfile};
export function validTtsDraftAction(v:unknown):v is TtsDraftAction{const a=v as TtsDraftAction;return exact(v,["expectedVersion","requestNonce","profile"])&&integer(a.expectedVersion,0,999)&&typeof a.requestNonce==="string"&&uuid.test(a.requestNonce)&&validTtsDraft(a.profile);}
export const ttsDraftReady=(env:Env,site:string)=>managedTenantRuntimeAllowed(env,site)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_TTS_DRAFT_READY==="enabled";
const profile=[
 ["index","community_tts_draft_global_time","23653d746f255b9ce9a971667deb768eba0776481dbea27e5626d2aa2c1e3716"],
 ["trigger","community_tts_draft_guard","801d734cc99f5d4239c8783bfd9ecf5d67f8d4d0fe0ccce91a3fbc06172b6bac"],
 ["trigger","community_tts_draft_immutable_delete","7bf39df9529596a70fa0f9df19a130387b01bc92a2a4b1fa9b8a81ea32cbe328"],
 ["trigger","community_tts_draft_immutable_update","c8b81821f854c96098a7da14b3f2c59512bd8a4b5ca007554b182bbc5e26b2bd"],
 ["index","community_tts_draft_site_time","b2c149d53becd8eb7b15c208bb70cc27d86b8d4de56d55165824158d70f07390"],
 ["table","community_tts_profile_drafts","b93f30e5fa679a7123b6cdc8eb5d1566d5586b1f9104b8629fe30123889da053"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readTtsDraftSchemas(env:Env){try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
const connection=(p:string)=>`EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=${p}.site_id AND t.id=${p}.connection_id AND t.broadcaster_id=${p}.channel_id AND g.generation=${p}.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))`;
const latest="p.version=(SELECT max(x.version) FROM community_tts_profile_drafts x WHERE x.site_id=p.site_id)";
type Row={version:number;profile_json:string;recorded_at_ms:number;bound:number};
function view(r:Row){try{const p=JSON.parse(r.profile_json);return integer(r.version,1,1000)&&integer(r.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)&&[0,1].includes(r.bound)&&validTtsDraft(p)?{version:r.version,profile:p,updatedAtMs:r.recorded_at_ms,bindingCurrent:r.bound===1}:null;}catch{return null;}}
async function current(env:Env,site:string,a:ManagedLifecycleActor,now:number,s:QuizSchemaObject[]){const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);return env.DB.prepare(`SELECT p.version,p.profile_json,p.recorded_at_ms,${connection("p")} AS bound FROM community_tts_profile_drafts p WHERE p.site_id=? AND ${latest} AND ${f.sql} AND ${sf.sql}`).bind(Math.ceil(now/1000),site,...f.values,...sf.args).first<Row>();}
export async function readTtsDraft(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!ttsDraftReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await readTtsDraftSchemas(env);if(!s)return {code:"schema_unavailable"};const row=await current(env,site,a,now,s),v=row?view(row):null;return row&&!v?{code:"storage_unavailable"}:{code:"ok",draft:v,defaults:defaultTtsDraft()};}catch{return {code:"storage_unavailable"};}
}
export async function mutateTtsDraft(env:Env,site:string,a:ManagedLifecycleActor,action:TtsDraftAction,now=Date.now()){
 if(!ttsDraftReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||a.userId.length>128||!a.sessionHash||!validTtsDraftAction(action))return {code:"invalid"};
 try{const s=await readTtsDraftSchemas(env);if(!s)return {code:"schema_unavailable"};now=Math.max(now,Date.now());const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);
 const row=await env.DB.prepare(`INSERT INTO community_tts_profile_drafts(site_id,version,connection_id,channel_id,channel_generation,profile_json,actor_id,request_nonce,recorded_at_ms) SELECT ?,?+1,t.id,t.broadcaster_id,g.generation,?,?,?,? FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot') AND coalesce((SELECT max(version) FROM community_tts_profile_drafts WHERE site_id=?),0)=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING version,profile_json,recorded_at_ms,1 AS bound`).bind(site,action.expectedVersion,JSON.stringify(action.profile),a.userId,action.requestNonce,now,site,Math.ceil(now/1000),site,action.expectedVersion,...f.values,...sf.args).first<Row>();const v=row?view(row):null;return !v||v.version!==action.expectedVersion+1?{code:"conflict"}:{code:"ok",draft:v};
 }catch{return {code:"storage_unavailable"};}
}
