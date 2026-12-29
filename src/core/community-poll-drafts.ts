/** Private, no-stakes local poll planning. These revisions cannot start a poll,
 * publish a vote, send chat, or change any balance. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
const text=(v:unknown,max:number):v is string=>typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=1&&[...v].length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(v)&&!v.includes("{{")&&!v.includes("}}");
export type PollPlan={question:string;options:string[];durationSeconds:number};
export type PollAction={operation:"create"|"revise"|"cancel";pollId:string;expectedRevision:number;requestId:string;plan?:PollPlan};
export type PollRow=PollPlan&{pollId:string;revision:number;state:"draft"|"cancelled";updatedAtMs:number;bindingCurrent:boolean};
type Failure={code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
type Result={code:"ok";sampledAt:number;drafts:PollRow[]}|{code:"ok";draft:PollRow}|Failure;
export function validPollPlan(v:unknown):v is PollPlan{
 const p=v as PollPlan;if(!exact(v,["question","options","durationSeconds"])||!text(p.question,160)||!Array.isArray(p.options)||p.options.length<2||p.options.length>4||!p.options.every(o=>text(o,80))||new Set(p.options.map(o=>o.toLocaleLowerCase("hu-HU"))).size!==p.options.length)return false;
 const chatText="Szavazás: "+p.question+" | "+p.options.map((o,i)=>String.fromCharCode(65+i)+": "+o).join(" | ")+" | !szavaz A–"+String.fromCharCode(64+p.options.length);
 return [...chatText].length<=450&&integer(p.durationSeconds,15,600);
}
export function validPollAction(v:unknown):v is PollAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const a=v as PollAction,plan=a.operation==="create"||a.operation==="revise";
 return ["create","revise","cancel"].includes(a.operation)&&exact(a,["operation","pollId","expectedRevision","requestId",...(plan?["plan"]:[])])&&typeof a.pollId==="string"&&UUID.test(a.pollId)&&typeof a.requestId==="string"&&UUID.test(a.requestId)&&integer(a.expectedRevision,a.operation==="create"?0:1,a.operation==="create"?0:999)&&(plan?validPollPlan(a.plan):a.plan===undefined);
}
export function pollDraftReady(env:Env,siteId:string){return managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_POLL_DRAFT_READY==="enabled";}
const profile=[
 ["index","community_poll_draft_global_time","bff680a47532b9f6a0941b45c380b64f8ebecd8d5825d6f0a77abb40b67e168f"],
 ["trigger","community_poll_draft_immutable_delete","05b7e23449aad87aec5b25b894b9a68826a8f7daf022d8cd218cdcf444fc1a8a"],
 ["trigger","community_poll_draft_immutable_update","730202e8b2598d750b3d8068cfbd118de8a840327a630dd8f1ab87ac6b37283b"],
 ["table","community_poll_draft_revisions","e573383a35ea9c5806d39c904101d86e40af74ce049f337e12976dcf904c0789"],
 ["index","community_poll_draft_site_time","887d50a482a6cdc07b16e8948ddd9f4a8e4adc9771156f44bda61e59ca79f701"],
 ["trigger","community_poll_draft_transition","69ac001efc3d106483264278fb47e8014995ca7194e9ea3e56809ac167373d42"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export type PollSchemaObject={type:string;name:string;sql:string};
export async function readPollDraftSchema(env:Env){
 try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<PollSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}
}
export const pollSchemaFence=(s:PollSchemaObject[])=>({sql:s.map(()=>"EXISTS(SELECT 1 FROM sqlite_master WHERE type=? AND name=? AND sql=?)").join(" AND "),args:s.flatMap(x=>[x.type,x.name,x.sql])});
const columns="poll_id,revision,question,options_json,duration_seconds,state,recorded_at_ms";
const connection=(prefix:string)=>`EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=${prefix}.site_id AND t.id=${prefix}.connection_id AND t.broadcaster_id=${prefix}.channel_id AND g.generation=${prefix}.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))`;
const current="p.revision=(SELECT max(x.revision) FROM community_poll_draft_revisions x WHERE x.site_id=p.site_id AND x.poll_id=p.poll_id)";
type Raw={poll_id:string;revision:number;question:string;options_json:string;duration_seconds:number;state:PollRow["state"];recorded_at_ms:number;bound:number};
function project(r:Raw):PollRow|null{
 try{const plan={question:r.question,options:JSON.parse(r.options_json),durationSeconds:r.duration_seconds};return UUID.test(r.poll_id)&&integer(r.revision,1,1000)&&integer(r.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)&&["draft","cancelled"].includes(r.state)&&[0,1].includes(r.bound)&&validPollPlan(plan)?{...plan,pollId:r.poll_id,revision:r.revision,state:r.state,updatedAtMs:r.recorded_at_ms,bindingCurrent:r.bound===1}:null;}catch{return null;}
}
export async function readPollDrafts(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Result>{
 if(!pollDraftReady(env,siteId))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};if(!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{const s=await readPollDraftSchema(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,siteId,actor,now),sf=pollSchemaFence(s);
 const r=await env.DB.prepare(`SELECT ${columns},CASE WHEN p.state='draft' AND ${connection("p")} THEN 1 ELSE 0 END AS bound FROM community_poll_draft_revisions p WHERE p.site_id=? AND ${current} AND ${f.sql} AND ${sf.sql} ORDER BY p.recorded_at_ms DESC,p.poll_id LIMIT 101`).bind(Math.ceil(now/1000),siteId,...f.values,...sf.args).all<Raw>();
 const raw=r.results,rows=raw.map(project);if(raw.length>100||new Set(raw.map(x=>x.poll_id)).size!==raw.length||rows.some(x=>x===null)||!raw.every((x,i)=>{const prev=raw[i-1];return x.recorded_at_ms<=now&&(x.state!=="cancelled"||x.revision>=2&&x.bound===0)&&(!prev||prev.recorded_at_ms>x.recorded_at_ms||prev.recorded_at_ms===x.recorded_at_ms&&prev.poll_id<x.poll_id);}))return {code:"storage_unavailable"};return {code:"ok",sampledAt:now,drafts:rows as PollRow[]};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutatePollDraft(env:Env,siteId:string,actor:ManagedLifecycleActor,a:PollAction,now=Date.now()):Promise<Result>{
 if(!pollDraftReady(env,siteId))return {code:"disabled"};
 if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validPollAction(a)||!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{const s=await readPollDraftSchema(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,siteId,actor,now),sf=pollSchemaFence(s),p=a.plan;
 const cap=await env.DB.prepare(`SELECT ((SELECT count(*) FROM community_poll_draft_revisions WHERE site_id=?)<1000 AND (?<>'create' OR (SELECT count(*) FROM community_poll_draft_revisions WHERE site_id=? AND revision=1)<100) AND (SELECT count(*) FROM community_poll_draft_revisions WHERE site_id=? AND recorded_at_ms>=?)<10 AND (SELECT count(*) FROM community_poll_draft_revisions WHERE site_id=? AND recorded_at_ms>=?)<100 AND (SELECT count(*) FROM community_poll_draft_revisions WHERE recorded_at_ms>=?)<5000) AS ok WHERE ${f.sql}`).bind(siteId,a.operation,siteId,siteId,now-60000,siteId,now-86400000,now-86400000,...f.values).first<{ok:number}>();
 if(!cap)return {code:"authorization_changed"};if(!cap.ok)return {code:"limit_reached"};
 const insert="INSERT INTO community_poll_draft_revisions(site_id,poll_id,revision,connection_id,channel_id,channel_generation,question,options_json,duration_seconds,state,operation,request_id,actor_id,recorded_at_ms) ";
 let row:Raw|null;
 if(a.operation==="create"&&p){
 row=await env.DB.prepare(insert+`SELECT ?,?,1,t.id,t.broadcaster_id,g.generation,?,?,?,'draft','create',?,?,? FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot') AND NOT EXISTS(SELECT 1 FROM community_poll_draft_revisions WHERE site_id=? AND poll_id=?) AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${columns},1 AS bound`).bind(siteId,a.pollId,p.question,JSON.stringify(p.options),p.durationSeconds,a.requestId,actor.userId,now,siteId,Math.ceil(now/1000),siteId,a.pollId,...f.values,...sf.args).first<Raw>();
 }else if(a.operation==="revise"&&p){
 row=await env.DB.prepare(insert+`SELECT p.site_id,p.poll_id,p.revision+1,p.connection_id,p.channel_id,p.channel_generation,?,?,?,'draft','revise',?,?,? FROM community_poll_draft_revisions p WHERE p.site_id=? AND p.poll_id=? AND p.revision=? AND p.state='draft' AND ${current} AND p.recorded_at_ms<=? AND ${connection("p")} AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${columns},1 AS bound`).bind(p.question,JSON.stringify(p.options),p.durationSeconds,a.requestId,actor.userId,now,siteId,a.pollId,a.expectedRevision,now,Math.ceil(now/1000),...f.values,...sf.args).first<Raw>();
 }else if(a.operation==="cancel"){
 row=await env.DB.prepare(insert+`SELECT p.site_id,p.poll_id,p.revision+1,p.connection_id,p.channel_id,p.channel_generation,p.question,p.options_json,p.duration_seconds,'cancelled','cancel',?,?,? FROM community_poll_draft_revisions p WHERE p.site_id=? AND p.poll_id=? AND p.revision=? AND p.state='draft' AND ${current} AND p.recorded_at_ms<=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${columns},0 AS bound`).bind(a.requestId,actor.userId,now,siteId,a.pollId,a.expectedRevision,now,...f.values,...sf.args).first<Raw>();
 }else return {code:"invalid"};
 if(!row)return {code:"conflict"};const draft=project(row);return draft?{code:"ok",draft}:{code:"storage_unavailable"};
 }catch{return {code:"storage_unavailable"};}
}
