/** Local quiz session lifecycle. Separate gate from draft authoring and any
 * future signed answer or public/OBS capability; no provider I/O or points. */
import type {Env} from "../types/env";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {quizDraftReady,readQuizDrafts,readQuizDraftSchema,quizSchemaFence,type QuizSchemaObject} from "./community-quiz-drafts";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const int=(n:unknown,a:number,b:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=a&&n<=b;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
export type QuizSessionAction={action:"start";sessionId:string;quizId:string;quizRevision:number;requestId:string}|{action:"close";sessionId:string;expectedVersion:1;requestId:string};
export type QuizSessionRow={sessionId:string;quizId:string;quizRevision:number;version:1|2;state:"open"|"expired"|"closed";question:string;options:string[];openedAtMs:number;closesAtMs:number;closedAtMs:number|null;bindingCurrent:boolean};
type DraftChoice={quizId:string;revision:number;question:string;options:string[];durationSeconds:number;bindingCurrent:boolean};
type Failure={code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
type Result={code:"ok";drafts:DraftChoice[];sessions:QuizSessionRow[]}|{code:"ok";session:QuizSessionRow}|Failure;
export function validQuizSessionAction(v:unknown):v is QuizSessionAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as QuizSessionAction;
 if(typeof a.sessionId!=="string"||!uuid.test(a.sessionId)||typeof a.requestId!=="string"||!uuid.test(a.requestId))return false;
 return a.action==="start"?exact(v,["action","sessionId","quizId","quizRevision","requestId"])&&typeof a.quizId==="string"&&uuid.test(a.quizId)&&int(a.quizRevision,1,1000):a.action==="close"&&exact(v,["action","sessionId","expectedVersion","requestId"])&&a.expectedVersion===1;
}
const enabled=(env:Env,site:string)=>quizDraftReady(env,site)&&env.CREATOR_QUIZ_SESSION_READY==="enabled";
const profile=[
 ["trigger","community_quiz_session_close_guard","abecf89305e8201fa00175f1c68464a919db10c9696909619b8822c534906d67"],
 ["index","community_quiz_session_global_time","b18648a9c1a1d48866b1664e48f161f17a8b0f250b1c94f800164d1f9cc22a06"],
 ["trigger","community_quiz_session_immutable_delete","a9ad0d4c52c39a4188fdaaf855560133776b323d6c73e64f8e9f45d40b302341"],
 ["index","community_quiz_session_one_open","db7180cb586cadbb6ba1aed8c34619d9b9d383db8fe2026562aa9194a5e380ec"],
 ["index","community_quiz_session_site_time","6230748311ce95fab69ad90a278d5af14210c814f9d39d492856e00ad745854b"],
 ["trigger","community_quiz_session_start_guard","7d6935e7eafdad0c21e64a91d3b104929a4c3029a3dedbbbc63c5a75232eb449"],
 ["table","community_quiz_sessions","7fb4376077bd017d79cf1685dd74f3ab2bc40b4d5e758f81b12d20261bd69cdf"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readQuizSessionSchemas(env:Env){
 try{const drafts=await readQuizDraftSchema(env);if(!drafts)return null;
 const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...drafts,...r.results];}catch{return null;}
}
const connection=(p:string)=>`EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=${p}.site_id AND t.id=${p}.connection_id AND t.broadcaster_id=${p}.channel_id AND g.generation=${p}.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))`;
const cols="s.session_id,s.quiz_id,s.quiz_revision,s.version,s.state,s.opened_at_ms,s.closes_at_ms,s.closed_at_ms,p.question,p.options_json";
type Raw={session_id:string;quiz_id:string;quiz_revision:number;version:1|2;state:"open"|"closed";opened_at_ms:number;closes_at_ms:number;closed_at_ms:number|null;question:string;options_json:string;bound:number};
function project(r:Raw,now:number):QuizSessionRow|null{
 try{const options:unknown=JSON.parse(r.options_json);if(!uuid.test(r.session_id)||!uuid.test(r.quiz_id)||!int(r.quiz_revision,1,1000)||!int(r.opened_at_ms,0,now)||!int(r.closes_at_ms,r.opened_at_ms+15000,r.opened_at_ms+120000)||r.state==="open"&&(r.version!==1||r.closed_at_ms!==null)||r.state==="closed"&&(r.version!==2||!int(r.closed_at_ms,r.opened_at_ms,Math.min(now,r.closes_at_ms)))||!["open","closed"].includes(r.state)||typeof r.question!=="string"||!r.question.length||[...r.question].length>160||!Array.isArray(options)||options.length<2||options.length>4||!options.every(o=>typeof o==="string"&&o.length&&[...o].length<=80)||![0,1].includes(r.bound))return null;
 return {sessionId:r.session_id,quizId:r.quiz_id,quizRevision:r.quiz_revision,version:r.version,state:r.state==="closed"?"closed":r.closes_at_ms<=now?"expired":"open",question:r.question,options:options as string[],openedAtMs:r.opened_at_ms,closesAtMs:r.closes_at_ms,closedAtMs:r.closed_at_ms,bindingCurrent:r.bound===1};
 }catch{return null;}
}
async function readSessions(env:Env,siteId:string,actor:ManagedLifecycleActor,s:QuizSchemaObject[],now:number,sessionId?:string){
 const f=managedLifecycleRequestFence(env,siteId,actor,now),sf=quizSchemaFence(s);
 const q=await env.DB.prepare(`SELECT ${cols},${connection("s")} AS bound FROM community_quiz_sessions s JOIN community_quiz_draft_revisions p ON p.site_id=s.site_id AND p.quiz_id=s.quiz_id AND p.revision=s.quiz_revision WHERE s.site_id=? ${sessionId===undefined?"":"AND s.session_id=?"} AND ${f.sql} AND ${sf.sql} ORDER BY (s.state='open') DESC,s.opened_at_ms DESC,s.session_id LIMIT 30`).bind(Math.ceil(now/1000),siteId,...(sessionId===undefined?[]:[sessionId]),...f.values,...sf.args).all<Raw>();
 const rows=q.results.map(r=>project(r,now));if(rows.some(r=>r===null))throw Error("quiz_session_projection");return rows as QuizSessionRow[];
}
export async function readQuizSessions(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Result>{
 if(!enabled(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};
 try{const s=await readQuizSessionSchemas(env);if(!s)return {code:"schema_unavailable"};
 const drafts=await readQuizDrafts(env,site,actor,now);if(drafts.code!=="ok")return drafts;if(!("drafts" in drafts))return {code:"storage_unavailable"};
 const sessions=await readSessions(env,site,actor,s,now);
 return {code:"ok",drafts:drafts.drafts.filter(d=>d.state==="draft").map(d=>({quizId:d.quizId,revision:d.revision,question:d.question,options:d.options,durationSeconds:d.durationSeconds,bindingCurrent:d.bindingCurrent})),sessions};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateQuizSession(env:Env,site:string,actor:ManagedLifecycleActor,a:QuizSessionAction,now=Date.now()):Promise<Result>{
 if(!enabled(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validQuizSessionAction(a)||!int(now,0,Number.MAX_SAFE_INTEGER-120000))return {code:"invalid"};
 try{const s=await readQuizSessionSchemas(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=quizSchemaFence(s);
 if(a.action==="start"){
 const cap=await env.DB.prepare(`SELECT ((SELECT count(*) FROM community_quiz_sessions WHERE site_id=?)<300 AND (SELECT count(*) FROM community_quiz_sessions WHERE site_id=? AND opened_at_ms>=?)<3 AND (SELECT count(*) FROM community_quiz_sessions WHERE site_id=? AND opened_at_ms>=?)<30 AND (SELECT count(*) FROM community_quiz_sessions WHERE opened_at_ms>=?)<1000) AS ok WHERE ${f.sql}`).bind(site,site,now-60000,site,now-86400000,now-86400000,...f.values).first<{ok:number}>();
 if(!cap)return {code:"authorization_changed"};if(!cap.ok)return {code:"limit_reached"};
 const r=await env.DB.prepare(`INSERT INTO community_quiz_sessions(site_id,session_id,quiz_id,quiz_revision,connection_id,channel_id,channel_generation,version,state,opened_at_ms,closes_at_ms,opened_by,start_request_id)
 SELECT p.site_id,?,p.quiz_id,p.revision,p.connection_id,p.channel_id,p.channel_generation,1,'open',?,?+1000*p.duration_seconds,?,? FROM community_quiz_draft_revisions p WHERE p.site_id=? AND p.quiz_id=? AND p.revision=? AND p.state='draft' AND p.revision=(SELECT max(x.revision) FROM community_quiz_draft_revisions x WHERE x.site_id=p.site_id AND x.quiz_id=p.quiz_id) AND p.recorded_at_ms<=? AND ${connection("p")} AND NOT EXISTS(SELECT 1 FROM community_quiz_sessions WHERE site_id=? AND state='open') AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING session_id`)
 .bind(a.sessionId,now,now,actor.userId,a.requestId,site,a.quizId,a.quizRevision,now,Math.ceil(now/1000),site,...f.values,...sf.args).first<{session_id:string}>();
 if(r?.session_id!==a.sessionId)return {code:"conflict"};
 }else{
 const r=await env.DB.prepare(`UPDATE community_quiz_sessions SET version=2,state='closed',closed_at_ms=min(closes_at_ms,?),closed_by=?,close_request_id=? WHERE site_id=? AND session_id=? AND version=? AND state='open' AND opened_at_ms<=? AND start_request_id<>? AND ${f.sql} AND ${sf.sql} RETURNING session_id`).bind(now,actor.userId,a.requestId,site,a.sessionId,a.expectedVersion,now,a.requestId,...f.values,...sf.args).first<{session_id:string}>();
 if(r?.session_id!==a.sessionId)return {code:"conflict"};
 }
 const rows=await readSessions(env,site,actor,s,now,a.sessionId);return rows.length===1?{code:"ok",session:rows[0]}:{code:"authorization_changed"};
 }catch{return {code:"storage_unavailable"};}
}
