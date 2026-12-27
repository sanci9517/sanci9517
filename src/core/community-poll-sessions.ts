/** Local poll session lifecycle. Separate gate from draft authoring and any
 * future signed vote or public/OBS capability; no provider I/O or points. */
import type {Env} from "../types/env";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {pollDraftReady,readPollDrafts,readPollDraftSchema,pollSchemaFence,type PollSchemaObject} from "./community-poll-drafts";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const int=(n:unknown,a:number,b:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=a&&n<=b;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
export type PollSessionAction={action:"start";sessionId:string;pollId:string;pollRevision:number;requestId:string}|{action:"close";sessionId:string;expectedVersion:1;requestId:string};
export type PollSessionRow={sessionId:string;pollId:string;pollRevision:number;version:1|2;state:"open"|"expired"|"closed";question:string;options:string[];openedAtMs:number;closesAtMs:number;closedAtMs:number|null;bindingCurrent:boolean};
type DraftChoice={pollId:string;revision:number;question:string;options:string[];durationSeconds:number;bindingCurrent:boolean};
type Failure={code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
type Result={code:"ok";drafts:DraftChoice[];sessions:PollSessionRow[]}|{code:"ok";session:PollSessionRow}|Failure;
export function validPollSessionAction(v:unknown):v is PollSessionAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as PollSessionAction;
 if(typeof a.sessionId!=="string"||!uuid.test(a.sessionId)||typeof a.requestId!=="string"||!uuid.test(a.requestId))return false;
 return a.action==="start"?exact(v,["action","sessionId","pollId","pollRevision","requestId"])&&typeof a.pollId==="string"&&uuid.test(a.pollId)&&int(a.pollRevision,1,1000):a.action==="close"&&exact(v,["action","sessionId","expectedVersion","requestId"])&&a.expectedVersion===1;
}
const enabled=(env:Env,site:string)=>pollDraftReady(env,site)&&env.CREATOR_POLL_SESSION_READY==="enabled";
const profile=[
 ["trigger","community_poll_session_close_guard","68e3749743b2253ab82c6cbe488f881f41a3a2f86584aa5056d14342838cfb02"],
 ["index","community_poll_session_global_time","b7b73d3a544644ac1b749ecd627f52976c4d833c9f0b6b19fbb2359dca4f8000"],
 ["trigger","community_poll_session_immutable_delete","d49072038c929e5ea605687082df82a4c5d41b44eb340a5d6c6b44a7f82517be"],
 ["index","community_poll_session_one_open","f9bcf4aa3799f5e351375770ad5f6d698fc0bafaa217ef3f95ffd4891c91546f"],
 ["index","community_poll_session_site_time","db2f1a28f9c97f78f5a94e2ed3939bdc097ee3d63e3a7bb16224d21c96e54633"],
 ["trigger","community_poll_session_start_guard","46c7fcb94971439204b55d26ce83b05291183844361563d8ee5f25a977008fed"],
 ["table","community_poll_sessions","77fa804e49026ebb83e2929cc89266b426931f7e42c77f296aacfdd35313f179"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readPollSessionSchemas(env:Env){
 try{const drafts=await readPollDraftSchema(env);if(!drafts)return null;
 const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<PollSchemaObject>();if(r.results.length!==profile.length)return null;
 for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...drafts,...r.results];}catch{return null;}
}
const connection=(p:string)=>`EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=${p}.site_id AND t.id=${p}.connection_id AND t.broadcaster_id=${p}.channel_id AND g.generation=${p}.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))`;
const cols="s.session_id,s.poll_id,s.poll_revision,s.version,s.state,s.opened_at_ms,s.closes_at_ms,s.closed_at_ms,p.question,p.options_json";
type Raw={session_id:string;poll_id:string;poll_revision:number;version:1|2;state:"open"|"closed";opened_at_ms:number;closes_at_ms:number;closed_at_ms:number|null;question:string;options_json:string;bound:number};
function project(r:Raw,now:number):PollSessionRow|null{
 try{const options:unknown=JSON.parse(r.options_json);if(!uuid.test(r.session_id)||!uuid.test(r.poll_id)||!int(r.poll_revision,1,1000)||!int(r.opened_at_ms,0,now)||!int(r.closes_at_ms,r.opened_at_ms+15000,r.opened_at_ms+600000)||r.state==="open"&&(r.version!==1||r.closed_at_ms!==null)||r.state==="closed"&&(r.version!==2||!int(r.closed_at_ms,r.opened_at_ms,Math.min(now,r.closes_at_ms)))||!["open","closed"].includes(r.state)||typeof r.question!=="string"||!r.question.length||[...r.question].length>160||!Array.isArray(options)||options.length<2||options.length>4||!options.every(o=>typeof o==="string"&&o.length&&[...o].length<=80)||![0,1].includes(r.bound))return null;
 return {sessionId:r.session_id,pollId:r.poll_id,pollRevision:r.poll_revision,version:r.version,state:r.state==="closed"?"closed":r.closes_at_ms<=now?"expired":"open",question:r.question,options:options as string[],openedAtMs:r.opened_at_ms,closesAtMs:r.closes_at_ms,closedAtMs:r.closed_at_ms,bindingCurrent:r.bound===1};
 }catch{return null;}
}
async function readSessions(env:Env,siteId:string,actor:ManagedLifecycleActor,s:PollSchemaObject[],now:number,sessionId?:string){
 const f=managedLifecycleRequestFence(env,siteId,actor,now),sf=pollSchemaFence(s);
 const q=await env.DB.prepare(`SELECT ${cols},${connection("s")} AS bound FROM community_poll_sessions s JOIN community_poll_draft_revisions p ON p.site_id=s.site_id AND p.poll_id=s.poll_id AND p.revision=s.poll_revision WHERE s.site_id=? ${sessionId===undefined?"":"AND s.session_id=?"} AND ${f.sql} AND ${sf.sql} ORDER BY (s.state='open') DESC,s.opened_at_ms DESC,s.session_id LIMIT 30`).bind(Math.ceil(now/1000),siteId,...(sessionId===undefined?[]:[sessionId]),...f.values,...sf.args).all<Raw>();
 const rows=q.results.map(r=>project(r,now));if(rows.some(r=>r===null))throw Error("poll_session_projection");return rows as PollSessionRow[];
}
export async function readPollSessions(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Result>{
 if(!enabled(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};
 try{const s=await readPollSessionSchemas(env);if(!s)return {code:"schema_unavailable"};
 const drafts=await readPollDrafts(env,site,actor,now);if(drafts.code!=="ok")return drafts;if(!("drafts" in drafts))return {code:"storage_unavailable"};
 const sessions=await readSessions(env,site,actor,s,now);
 return {code:"ok",drafts:drafts.drafts.filter(d=>d.state==="draft").map(d=>({pollId:d.pollId,revision:d.revision,question:d.question,options:d.options,durationSeconds:d.durationSeconds,bindingCurrent:d.bindingCurrent})),sessions};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutatePollSession(env:Env,site:string,actor:ManagedLifecycleActor,a:PollSessionAction,now=Date.now()):Promise<Result>{
 if(!enabled(env,site))return {code:"disabled"};if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validPollSessionAction(a)||!int(now,0,Number.MAX_SAFE_INTEGER-600000))return {code:"invalid"};
 try{const s=await readPollSessionSchemas(env);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=pollSchemaFence(s);
 if(a.action==="start"){
 const cap=await env.DB.prepare(`SELECT ((SELECT count(*) FROM community_poll_sessions WHERE site_id=?)<300 AND (SELECT count(*) FROM community_poll_sessions WHERE site_id=? AND opened_at_ms>=?)<3 AND (SELECT count(*) FROM community_poll_sessions WHERE site_id=? AND opened_at_ms>=?)<30 AND (SELECT count(*) FROM community_poll_sessions WHERE opened_at_ms>=?)<1000) AS ok WHERE ${f.sql}`).bind(site,site,now-60000,site,now-86400000,now-86400000,...f.values).first<{ok:number}>();
 if(!cap)return {code:"authorization_changed"};if(!cap.ok)return {code:"limit_reached"};
 const r=await env.DB.prepare(`INSERT INTO community_poll_sessions(site_id,session_id,poll_id,poll_revision,connection_id,channel_id,channel_generation,version,state,opened_at_ms,closes_at_ms,opened_by,start_request_id)
 SELECT p.site_id,?,p.poll_id,p.revision,p.connection_id,p.channel_id,p.channel_generation,1,'open',?,?+1000*p.duration_seconds,?,? FROM community_poll_draft_revisions p WHERE p.site_id=? AND p.poll_id=? AND p.revision=? AND p.state='draft' AND p.revision=(SELECT max(x.revision) FROM community_poll_draft_revisions x WHERE x.site_id=p.site_id AND x.poll_id=p.poll_id) AND p.recorded_at_ms<=? AND ${connection("p")} AND NOT EXISTS(SELECT 1 FROM community_poll_sessions WHERE site_id=? AND state='open') AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING session_id`)
 .bind(a.sessionId,now,now,actor.userId,a.requestId,site,a.pollId,a.pollRevision,now,Math.ceil(now/1000),site,...f.values,...sf.args).first<{session_id:string}>();
 if(r?.session_id!==a.sessionId)return {code:"conflict"};
 }else{
 const r=await env.DB.prepare(`UPDATE community_poll_sessions SET version=2,state='closed',closed_at_ms=min(closes_at_ms,?),closed_by=?,close_request_id=? WHERE site_id=? AND session_id=? AND version=? AND state='open' AND opened_at_ms<=? AND start_request_id<>? AND ${f.sql} AND ${sf.sql} RETURNING session_id`).bind(now,actor.userId,a.requestId,site,a.sessionId,a.expectedVersion,now,a.requestId,...f.values,...sf.args).first<{session_id:string}>();
 if(r?.session_id!==a.sessionId)return {code:"conflict"};
 }
 const rows=await readSessions(env,site,actor,s,now,a.sessionId);return rows.length===1?{code:"ok",session:rows[0]}:{code:"authorization_changed"};
 }catch{return {code:"storage_unavailable"};}
}
