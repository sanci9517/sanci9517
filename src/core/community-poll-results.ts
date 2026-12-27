/** Exact private aggregate result. While a poll is open or expired without
 * explicit close, reveal only total participation, never option distribution
 * before explicit close. No viewer identity, ranking, score, payout or provider. */
import type {Env} from "../types/env";
import {pollChatFlag,readPollVoteSchemas} from "./community-poll-chat";
import {pollSchemaFence} from "./community-poll-drafts";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export type PollResultRaw={session_id:string;poll_id:string;poll_revision:number;state:string;opened_at_ms:number;closes_at_ms:number;closed_at_ms:number|null;question:string;options_json:string;vote_count:number;count0:number|null;count1:number|null;count2:number|null;count3:number|null};
export type PollResult={sessionId:string;pollId:string;pollRevision:number;state:"open"|"expired"|"closed";question:string;options:string[];voteCount:number;counts:number[]|null};
export function projectPollResult(r:PollResultRaw,now:number):PollResult|null{
 try{const options:unknown=JSON.parse(r.options_json);if(!UUID.test(r.session_id)||!UUID.test(r.poll_id)||!int(r.poll_revision,1,1000)||!["open","closed"].includes(r.state)||typeof r.question!=="string"||!r.question.length||[...r.question].length>160||!Array.isArray(options)||options.length<2||options.length>4||!options.every(o=>typeof o==="string"&&o.length&&[...o].length<=80)||!int(r.opened_at_ms,0,now)||!int(r.closes_at_ms,r.opened_at_ms+15000,r.opened_at_ms+600000)||!int(r.vote_count,0,500))return null;
 const all=[r.count0,r.count1,r.count2,r.count3];const closed=r.state==="closed";
 if(closed?(!int(r.closed_at_ms,r.opened_at_ms,Math.min(now,r.closes_at_ms))||!all.every(v=>int(v,0,500))||all.slice(options.length).some(v=>v!==0)||(all as number[]).reduce((a,b)=>a+b,0)!==r.vote_count):r.closed_at_ms!==null||all.some(v=>v!==null))return null;
 return {sessionId:r.session_id,pollId:r.poll_id,pollRevision:r.poll_revision,state:closed?"closed":now>=r.closes_at_ms?"expired":"open",question:r.question,options:options as string[],voteCount:r.vote_count,counts:closed?all.slice(0,options.length) as number[]:null};
 }catch{return null;}
}
export async function readPollResult(env:Env,site:string,actor:ManagedLifecycleActor,sessionId:string,now=Date.now()){
 const result=(code:"disabled"|"schema_unavailable"|"not_found"|"authorization_changed"|"storage_unavailable"|"ok",view:PollResult|null=null)=>({code,result:view});
 if(!pollChatFlag(env,site))return result("disabled");if(!actor.host||!actor.userId||!actor.sessionHash)return result("authorization_changed");if(!UUID.test(sessionId))return result("not_found");
 try{const s=await readPollVoteSchemas(env);if(!s)return result("schema_unavailable");const f=managedLifecycleRequestFence(env,site,actor,now),sf=pollSchemaFence(s);
 const q=await env.DB.prepare(`SELECT s.session_id,s.poll_id,s.poll_revision,s.state,s.opened_at_ms,s.closes_at_ms,s.closed_at_ms,p.question,p.options_json,
 (SELECT count(*) FROM community_poll_votes a WHERE a.site_id=s.site_id AND a.session_id=s.session_id) AS vote_count,
 ${[0,1,2,3].map(i=>`CASE WHEN s.state='closed' THEN (SELECT count(*) FROM community_poll_votes a WHERE a.site_id=s.site_id AND a.session_id=s.session_id AND a.option_index=${i}) ELSE NULL END AS count${i}`).join(",")}
 FROM community_poll_sessions s JOIN community_poll_draft_revisions p ON p.site_id=s.site_id AND p.poll_id=s.poll_id AND p.revision=s.poll_revision
 WHERE s.site_id=? AND s.session_id=? AND s.opened_at_ms<=? AND ${f.sql} AND ${sf.sql}`).bind(site,sessionId,now,...f.values,...sf.args).first<PollResultRaw>();
 if(!q)return result("not_found");const view=projectPollResult(q,now);return view?result("ok",view):result("storage_unavailable");
 }catch{return result("storage_unavailable");}
}
