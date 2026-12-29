/** Private, no-stakes quiz planning. These revisions cannot start a quiz,
 * publish an answer, send chat, or change any balance. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
const text=(v:unknown,max:number):v is string=>typeof v==="string"&&v===v.trim().normalize("NFC")&&[...v].length>=1&&[...v].length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(v)&&!v.includes("{{")&&!v.includes("}}");
export type QuizPlan={question:string;options:string[];correctIndex:number;durationSeconds:number};
export type QuizAction={operation:"create"|"revise"|"cancel";quizId:string;expectedRevision:number;requestId:string;plan?:QuizPlan};
export type QuizRow=QuizPlan&{quizId:string;revision:number;state:"draft"|"cancelled";updatedAtMs:number;bindingCurrent:boolean};
type Failure={code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
type Result={code:"ok";sampledAt:number;drafts:QuizRow[]}|{code:"ok";draft:QuizRow}|Failure;
export function validQuizPlan(v:unknown):v is QuizPlan{
 const p=v as QuizPlan;if(!exact(v,["question","options","correctIndex","durationSeconds"])||!text(p.question,160)||!Array.isArray(p.options)||p.options.length<2||p.options.length>4||!p.options.every(o=>text(o,80))||new Set(p.options.map(o=>o.toLocaleLowerCase("hu-HU"))).size!==p.options.length)return false;
 return integer(p.correctIndex,0,p.options.length-1)&&integer(p.durationSeconds,15,120);
}
export function validQuizAction(v:unknown):v is QuizAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const a=v as QuizAction,plan=a.operation==="create"||a.operation==="revise";
 return ["create","revise","cancel"].includes(a.operation)&&exact(a,["operation","quizId","expectedRevision","requestId",...(plan?["plan"]:[])])&&typeof a.quizId==="string"&&UUID.test(a.quizId)&&typeof a.requestId==="string"&&UUID.test(a.requestId)&&integer(a.expectedRevision,a.operation==="create"?0:1,a.operation==="create"?0:999)&&(plan?validQuizPlan(a.plan):a.plan===undefined);
}
export function quizDraftReady(env:Env,siteId:string){return managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_QUIZ_DRAFT_READY==="enabled";}
const profile=[
 ["index","community_quiz_draft_global_time","8abb4d85e5af6f3cf26d56c74fdce1d6103a8344f1f30063ec538a42a3e4cbf9"],
 ["trigger","community_quiz_draft_immutable_delete","65b2e86b5679aab2fc58c09b6b58d13bb63b1300212d7eb4869b7dcf64f23d6d"],
 ["trigger","community_quiz_draft_immutable_update","820971525ec402d449348964d71f131e90fcae51df7c225fb8714139e7226ba8"],
 ["table","community_quiz_draft_revisions","3fc1139f10ca2500d72a7cc48bf06c1c8edb00b8e769d3922354e521e3053436"],
 ["index","community_quiz_draft_site_time","6c7d76241d1ef6a0008a4711818c2dd38f5de27e8bea947d601b67ec428b3072"],
 ["trigger","community_quiz_draft_transition","1d76b16abfe4b05e714bccd542b7d1ff95f4d30c7d8db54e2288e6cffece1dbd"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export type QuizSchemaObject={type:string;name:string;sql:string};
export async function readQuizDraftSchema(env:Env){
 try{const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return r.results;}catch{return null;}
}
export const quizSchemaFence=(s:QuizSchemaObject[])=>({sql:s.map(()=>"EXISTS(SELECT 1 FROM sqlite_master WHERE type=? AND name=? AND sql=?)").join(" AND "),args:s.flatMap(x=>[x.type,x.name,x.sql])});
const columns="quiz_id,revision,question,options_json,correct_index,duration_seconds,state,recorded_at_ms";
const connection=(prefix:string)=>`EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=${prefix}.site_id AND t.id=${prefix}.connection_id AND t.broadcaster_id=${prefix}.channel_id AND g.generation=${prefix}.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))`;
const current="p.revision=(SELECT max(x.revision) FROM community_quiz_draft_revisions x WHERE x.site_id=p.site_id AND x.quiz_id=p.quiz_id)";
type Raw={quiz_id:string;revision:number;question:string;options_json:string;correct_index:number;duration_seconds:number;state:QuizRow["state"];recorded_at_ms:number;bound:number};
function project(r:Raw):QuizRow|null{
 try{const plan={question:r.question,options:JSON.parse(r.options_json),correctIndex:r.correct_index,durationSeconds:r.duration_seconds};return UUID.test(r.quiz_id)&&integer(r.revision,1,1000)&&integer(r.recorded_at_ms,0,Number.MAX_SAFE_INTEGER)&&["draft","cancelled"].includes(r.state)&&[0,1].includes(r.bound)&&validQuizPlan(plan)?{...plan,quizId:r.quiz_id,revision:r.revision,state:r.state,updatedAtMs:r.recorded_at_ms,bindingCurrent:r.bound===1}:null;}catch{return null;}
}
export async function readQuizDrafts(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Result>{
 if(!quizDraftReady(env,siteId))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};if(!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{const s=await readQuizDraftSchema(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,siteId,actor,now),sf=quizSchemaFence(s);
 const r=await env.DB.prepare(`SELECT ${columns},CASE WHEN p.state='draft' AND ${connection("p")} THEN 1 ELSE 0 END AS bound FROM community_quiz_draft_revisions p WHERE p.site_id=? AND ${current} AND ${f.sql} AND ${sf.sql} ORDER BY p.recorded_at_ms DESC,p.quiz_id LIMIT 101`).bind(Math.ceil(now/1000),siteId,...f.values,...sf.args).all<Raw>();
 const raw=r.results,rows=raw.map(project);if(raw.length>100||new Set(raw.map(x=>x.quiz_id)).size!==raw.length||rows.some(x=>x===null)||!raw.every((x,i)=>{const prev=raw[i-1];return x.recorded_at_ms<=now&&(x.state!=="cancelled"||x.revision>=2&&x.bound===0)&&(!prev||prev.recorded_at_ms>x.recorded_at_ms||prev.recorded_at_ms===x.recorded_at_ms&&prev.quiz_id<x.quiz_id);}))return {code:"storage_unavailable"};return {code:"ok",sampledAt:now,drafts:rows as QuizRow[]};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateQuizDraft(env:Env,siteId:string,actor:ManagedLifecycleActor,a:QuizAction,now=Date.now()):Promise<Result>{
 if(!quizDraftReady(env,siteId))return {code:"disabled"};
 if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validQuizAction(a)||!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{const s=await readQuizDraftSchema(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,siteId,actor,now),sf=quizSchemaFence(s),p=a.plan;
 const cap=await env.DB.prepare(`SELECT ((SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=?)<1000 AND (?<>'create' OR (SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=? AND revision=1)<100) AND (SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=? AND recorded_at_ms>=?)<10 AND (SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=? AND recorded_at_ms>=?)<100 AND (SELECT count(*) FROM community_quiz_draft_revisions WHERE recorded_at_ms>=?)<5000) AS ok WHERE ${f.sql}`).bind(siteId,a.operation,siteId,siteId,now-60000,siteId,now-86400000,now-86400000,...f.values).first<{ok:number}>();
 if(!cap)return {code:"authorization_changed"};if(!cap.ok)return {code:"limit_reached"};
 const insert="INSERT INTO community_quiz_draft_revisions(site_id,quiz_id,revision,connection_id,channel_id,channel_generation,question,options_json,correct_index,duration_seconds,state,operation,request_id,actor_id,recorded_at_ms) ";
 let row:Raw|null;
 if(a.operation==="create"&&p){
 row=await env.DB.prepare(insert+`SELECT ?,?,1,t.id,t.broadcaster_id,g.generation,?,?,?,?,'draft','create',?,?,? FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot') AND NOT EXISTS(SELECT 1 FROM community_quiz_draft_revisions WHERE site_id=? AND quiz_id=?) AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${columns},1 AS bound`).bind(siteId,a.quizId,p.question,JSON.stringify(p.options),p.correctIndex,p.durationSeconds,a.requestId,actor.userId,now,siteId,Math.ceil(now/1000),siteId,a.quizId,...f.values,...sf.args).first<Raw>();
 }else if(a.operation==="revise"&&p){
 row=await env.DB.prepare(insert+`SELECT p.site_id,p.quiz_id,p.revision+1,p.connection_id,p.channel_id,p.channel_generation,?,?,?,?,'draft','revise',?,?,? FROM community_quiz_draft_revisions p WHERE p.site_id=? AND p.quiz_id=? AND p.revision=? AND p.state='draft' AND ${current} AND p.recorded_at_ms<=? AND ${connection("p")} AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${columns},1 AS bound`).bind(p.question,JSON.stringify(p.options),p.correctIndex,p.durationSeconds,a.requestId,actor.userId,now,siteId,a.quizId,a.expectedRevision,now,Math.ceil(now/1000),...f.values,...sf.args).first<Raw>();
 }else if(a.operation==="cancel"){
 row=await env.DB.prepare(insert+`SELECT p.site_id,p.quiz_id,p.revision+1,p.connection_id,p.channel_id,p.channel_generation,p.question,p.options_json,p.correct_index,p.duration_seconds,'cancelled','cancel',?,?,? FROM community_quiz_draft_revisions p WHERE p.site_id=? AND p.quiz_id=? AND p.revision=? AND p.state='draft' AND ${current} AND p.recorded_at_ms<=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING ${columns},0 AS bound`).bind(a.requestId,actor.userId,now,siteId,a.quizId,a.expectedRevision,now,...f.values,...sf.args).first<Raw>();
 }else return {code:"invalid"};
 if(!row)return {code:"conflict"};const draft=project(row);return draft?{code:"ok",draft}:{code:"storage_unavailable"};
 }catch{return {code:"storage_unavailable"};}
}
