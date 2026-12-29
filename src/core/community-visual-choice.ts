/** Private, no-stakes, generic selection. No participant draw or external effect. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {auditedDrawIndex} from "./community-participation";
import {quizSchemaFence,type QuizSchemaObject} from "./community-quiz-drafts";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
const text=(v:unknown,max:number):v is string=>typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=1&&[...v].length<=max&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(v)&&!v.includes("{{")&&!v.includes("}}");
export type VisualChoicePlan={title:string;options:string[]};
export type VisualChoiceAction={action:"select";requestId:string;plan:VisualChoicePlan};
export function validVisualChoicePlan(v:unknown):v is VisualChoicePlan{
 if(!exact(v,["title","options"]))return false;const p=v as VisualChoicePlan;
 return text(p.title,80)&&Array.isArray(p.options)&&p.options.length>=2&&p.options.length<=12&&p.options.every(o=>text(o,40))&&new Set(p.options.map(o=>o.toLocaleLowerCase("hu-HU"))).size===p.options.length;
}
export function validVisualChoiceAction(v:unknown):v is VisualChoiceAction{
 if(!exact(v,["action","requestId","plan"]))return false;const a=v as VisualChoiceAction;return a.action==="select"&&typeof a.requestId==="string"&&uuid.test(a.requestId)&&validVisualChoicePlan(a.plan);
}
export const visualChoiceReady=(env:Env,site:string)=>managedTenantRuntimeAllowed(env,site)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_VISUAL_CHOICE_READY==="enabled";
const toHex=(a:Uint8Array)=>Array.from(a,b=>b.toString(16).padStart(2,"0")).join("");
const hashText=async(v:string)=>toHex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))));
const digest=async(p:VisualChoicePlan)=>hashText(JSON.stringify([p.title,p.options]));
const profile=[
 ["table","community_visual_choice_audit","53f8627f16b0e655dd95d02d143d9d274d7e5186bc662f7ee89e545374e9d9d5"],
 ["index","community_visual_choice_global_time","0ba1e0e178ae76ed83b06e9cb70ffacdfef2ad108e7cb820ca52c69c1c89f576"],
 ["trigger","community_visual_choice_guard","e9b131353909bb771ab0f097ae179a32c8dec99076a5424333132ec897714c54"],
 ["trigger","community_visual_choice_immutable_delete","bc2ea0a7840bcd089b0736966418aaa0cf1e3da1e17fcc812d2f24206f03036f"],
 ["trigger","community_visual_choice_immutable_update","1f003196635c1c030d5e58345e04764e694af5b08adcff109d22acf051fa0865"],
 ["index","community_visual_choice_site_time","45407400fc82db5ccb74151b23aa5623ef216770bc0c472f5863f47d85d6e44b"]
] as const;
async function schemas(env:Env){
 try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}
}
const current="t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')";
const cols="request_id,title,options_json,seed,options_digest,selected_index,recorded_at_ms";
type Raw={request_id:string;title:string;options_json:string;seed:string;options_digest:string;selected_index:number;recorded_at_ms:number};
export async function projectVisualChoice(r:Raw,now:number){
 try{const plan={title:r.title,options:JSON.parse(r.options_json)};if(!validVisualChoicePlan(plan)||!uuid.test(r.request_id)||!hex.test(r.seed)||!hex.test(r.options_digest)||!integer(r.selected_index,0,plan.options.length-1)||!integer(r.recorded_at_ms,0,now)||await digest(plan)!==r.options_digest||await auditedDrawIndex(r.seed,r.options_digest,r.options_digest,1,plan.options.length)!==r.selected_index)return null;
 return {requestId:r.request_id,...plan,seed:r.seed,optionsDigest:r.options_digest,selectedIndex:r.selected_index,recordedAtMs:r.recorded_at_ms};}catch{return null;}
}
export async function readVisualChoices(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!visualChoiceReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};if(!integer(now,0,8640000000000000))return {code:"storage_unavailable"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(s);
 // Current role/host/channel and schema gate the bounded private read.
 const q=await env.DB.prepare(`SELECT a.request_id,a.title,a.options_json,a.seed,a.options_digest,a.selected_index,a.recorded_at_ms FROM community_visual_choice_audit a JOIN site_twitch_connections t ON t.site_id=a.site_id AND t.id=a.connection_id AND t.broadcaster_id=a.channel_id JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id AND g.generation=a.channel_generation WHERE a.site_id=? AND ${current} AND ${f.sql} AND ${sf.sql} ORDER BY a.recorded_at_ms DESC,a.request_id ASC LIMIT 20`).bind(site,Math.ceil(now/1000),...f.values,...sf.args).all<Raw>();
 const rows=await Promise.all(q.results.map(r=>projectVisualChoice(r,now)));if(rows.length>20||rows.some(r=>r===null)||new Set(q.results.map(r=>r.request_id)).size!==rows.length||q.results.some((r,i)=>i>0&&(q.results[i-1].recorded_at_ms<r.recorded_at_ms||q.results[i-1].recorded_at_ms===r.recorded_at_ms&&q.results[i-1].request_id>=r.request_id)))return {code:"storage_unavailable"};return {code:"ok",sampledAt:now,choices:rows};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateVisualChoice(env:Env,site:string,actor:ManagedLifecycleActor,a:VisualChoiceAction,now=Date.now()){
 if(!visualChoiceReady(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validVisualChoiceAction(a)||!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{const s=await schemas(env);if(!s)return {code:"schema_unavailable"};const seed=toHex(crypto.getRandomValues(new Uint8Array(32))),d=await digest(a.plan),index=await auditedDrawIndex(seed,d,d,1,a.plan.options.length),commit=Date.now();if(commit<now||!visualChoiceReady(env,site))return {code:"conflict"};
 const f=managedLifecycleRequestFence(env,site,actor,commit),sf=quizSchemaFence(s);
 const q=await env.DB.prepare(`INSERT INTO community_visual_choice_audit(site_id,request_id,actor_id,connection_id,channel_id,channel_generation,title,options_json,seed,options_digest,selected_index,recorded_at_ms) SELECT ?,?,?,t.id,t.broadcaster_id,g.generation,?,?,?,?,?,? FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=? AND ${current} AND ${f.sql} AND ${sf.sql} AND (SELECT count(*) FROM community_visual_choice_audit WHERE site_id=?)<1000 AND (SELECT count(*) FROM community_visual_choice_audit WHERE site_id=? AND recorded_at_ms>=?)<5 AND (SELECT count(*) FROM community_visual_choice_audit WHERE site_id=? AND recorded_at_ms>=?)<50 AND (SELECT count(*) FROM community_visual_choice_audit WHERE recorded_at_ms>=?)<2000 ON CONFLICT DO NOTHING RETURNING ${cols}`).bind(site,a.requestId,actor.userId,a.plan.title,JSON.stringify(a.plan.options),seed,d,index,commit,site,Math.ceil(commit/1000),...f.values,...sf.args,site,site,commit-60000,site,commit-86400000,commit-86400000).first<Raw>();
 if(!q)return {code:"conflict"};const result=await projectVisualChoice(q,commit);return result?{code:"ok",choice:result}:{code:"storage_unavailable"};
 }catch{return {code:"storage_unavailable"};}
}
