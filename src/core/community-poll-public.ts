/** Separate exact site-scoped publication consent; question and closed
 * result are distinct states, latest grant only, no fallback after revoke. */
import type {Env} from "../types/env";
import {pollChatFlag,readPollVoteSchemas} from "./community-poll-chat";
import {readPollSessions} from "./community-poll-sessions";
import {projectPollResult,type PollResultRaw} from "./community-poll-results";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import type {PollSchemaObject} from "./community-poll-drafts";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===[...keys].sort().join(",");
export type PollPublicAction={action:"showQuestion"|"showResults";sessionId:string;sessionVersion:1|2;expectedGrantVersion:number;requestId:string}|{action:"revoke";sessionId:string;expectedGrantVersion:number;requestId:string};
export function validPollPublicAction(v:unknown):v is PollPublicAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as PollPublicAction;
 if(typeof a.sessionId!=="string"||!UUID.test(a.sessionId)||typeof a.requestId!=="string"||!UUID.test(a.requestId)||!int(a.expectedGrantVersion,0,999))return false;
 return a.action==="revoke"?a.expectedGrantVersion>0&&exact(v,["action","sessionId","expectedGrantVersion","requestId"]):exact(v,["action","sessionId","sessionVersion","expectedGrantVersion","requestId"])&&(a.action==="showQuestion"&&a.sessionVersion===1||a.action==="showResults"&&a.sessionVersion===2);
}
export const pollPublicReady=(env:Env,site:string)=>pollChatFlag(env,site)&&env.CREATOR_POLL_PUBLIC_READY==="enabled";
export const pollOverlayReady=(env:Env,site:string)=>pollChatFlag(env,site)&&env.CREATOR_POLL_OVERLAY_READY==="enabled";
type DisplayKind="public"|"overlay";
const table=(kind:DisplayKind)=>kind==="overlay"?"community_poll_overlay_grants":"community_poll_public_grants";
const displayReady=(env:Env,site:string,kind:DisplayKind)=>kind==="overlay"?pollOverlayReady(env,site):pollPublicReady(env,site);
const profile=[
 ["trigger","community_poll_public_grant_guard","1f8ff6f482222972f1be0a1221e98048384f762ecf59e201b536eebbc669c0e0"],
 ["trigger","community_poll_public_grant_immutable_delete","9c9197dbea93ff64cd2914fbb983b380abc82123a39d003151ca4922329686cd"],
 ["trigger","community_poll_public_grant_immutable_update","92228bfaeaf972071d1e45ec3586b43c257c1cb7647d3efd72f2247d3a4b3442"],
 ["index","community_poll_public_grant_time","019d57f4b8c389850256920a66df4ba39dde469efe251b02f677ffdcc08a16a9"],
 ["table","community_poll_public_grants","9a2ee862806d40b3a01d309c67566ea3a93dfdf84a7476fbcc8e17bf2123c727"]
] as const;
const overlayProfile=[
 ["trigger","community_poll_overlay_grant_guard","f2c445c790e5af08f0bcbec0013615d934325c43fdbb55d033e6be675fe7d712"],
 ["trigger","community_poll_overlay_grant_immutable_delete","7b0fc668c032dd614c86d52e76e94bfd61bdc9370afec5ece80363f5d258f2eb"],
 ["trigger","community_poll_overlay_grant_immutable_update","73f964661254c88141c99f66d2231b4fb7fca34954f3910c71d574e9a7f30e0e"],
 ["index","community_poll_overlay_grant_time","e2e8c9489dac7bad1d461aa8d1715a66196f1338a1eeae98358c682c71b4edd4"],
 ["table","community_poll_overlay_grants","5129468596574c43750c3c16b93811aec2b2ff885b8969e8c51b8963900a74a9"]
] as const;
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
async function schemas(env:Env,kind:DisplayKind){
 const selected=kind==="overlay"?overlayProfile:profile;
 try{const base=await readPollVoteSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?) ORDER BY name").bind(...selected.map(x=>x[1])).all<PollSchemaObject>();if(r.results.length!==selected.length)return null;
 for(let i=0;i<selected.length;i++){const p=selected[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hash(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
const schemaFence=(s:PollSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
const connection=(p:string)=>`EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=${p}.site_id AND t.id=${p}.connection_id AND t.broadcaster_id=${p}.channel_id AND g.generation=${p}.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))`;
const latest=(kind:DisplayKind)=>`g.grant_version=(SELECT max(x.grant_version) FROM ${table(kind)} x WHERE x.site_id=g.site_id)`;
type GrantView={version:number;sessionId:string;sessionVersion:1|2;state:"question"|"results"|"revoked";expiresAtMs:number;visible:boolean};
type GrantRow={grant_version:number;session_id:string;session_version:1|2;state:GrantView["state"];expires_at_ms:number;visible:number};
function project(r:GrantRow):GrantView|null{
 return int(r.grant_version,1,1000)&&UUID.test(r.session_id)&&[1,2].includes(r.session_version)&&["question","results","revoked"].includes(r.state)&&int(r.expires_at_ms,0,Number.MAX_SAFE_INTEGER)&&[0,1].includes(r.visible)?{version:r.grant_version,sessionId:r.session_id,sessionVersion:r.session_version,state:r.state,expiresAtMs:r.expires_at_ms,visible:r.visible===1}:null;
}
type Choice={sessionId:string;version:1|2;question:string;state:"open"|"expired"|"closed";bindingCurrent:boolean};
type Result={code:"ok";grant:GrantView|null;sessions:Choice[]}|{code:"ok";grant:GrantView|null}|{code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
async function readGrant(env:Env,site:string,actor:ManagedLifecycleActor,s:PollSchemaObject[],now:number,kind:DisplayKind){
 const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(s);
 const r=await env.DB.prepare(`SELECT g.grant_version,g.session_id,g.session_version,g.state,g.expires_at_ms,CASE WHEN g.expires_at_ms>? AND g.session_version=s.version AND ((g.state='question' AND s.state='open' AND s.closes_at_ms>?) OR (g.state='results' AND s.state='closed')) AND ${connection("s")} THEN 1 ELSE 0 END AS visible
 FROM ${table(kind)} g JOIN community_poll_sessions s ON s.site_id=g.site_id AND s.session_id=g.session_id WHERE g.site_id=? AND ${latest(kind)} AND ${f.sql} AND ${sf.sql}`).bind(now,now,Math.ceil(now/1000),site,...f.values,...sf.args).first<GrantRow>();
 if(!r)return null;const v=project(r);if(!v)throw Error("poll_public_projection");return v;
}
export async function readPollPublicAdmin(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now(),kind:DisplayKind="public"):Promise<Result>{
 if(!displayReady(env,site,kind))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};
 try{const s=await schemas(env,kind);if(!s)return {code:"schema_unavailable"};const list=await readPollSessions(env,site,actor,now);
 if(list.code!=="ok")return list;if(!("sessions" in list))return {code:"storage_unavailable"};
 return {code:"ok",grant:await readGrant(env,site,actor,s,now,kind),sessions:list.sessions.map(x=>({sessionId:x.sessionId,version:x.version,question:x.question,state:x.state,bindingCurrent:x.bindingCurrent}))};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutatePollPublicGrant(env:Env,site:string,actor:ManagedLifecycleActor,a:PollPublicAction,now=Date.now(),kind:DisplayKind="public"):Promise<Result>{
 if(!displayReady(env,site,kind))return {code:"disabled"};if(!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!validPollPublicAction(a)||!int(now,0,Number.MAX_SAFE_INTEGER-3600000))return {code:"invalid"};
 try{const s=await schemas(env,kind);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(s);
 const cap=await env.DB.prepare(`SELECT ((SELECT count(*) FROM ${table(kind)} WHERE site_id=? AND recorded_at_ms>=?)<10 AND (SELECT count(*) FROM ${table(kind)} WHERE site_id=? AND recorded_at_ms>=?)<100) AS ok WHERE ${f.sql}`).bind(site,now-60000,site,now-86400000,...f.values).first<{ok:number}>();if(!cap)return {code:"authorization_changed"};if(!cap.ok)return {code:"limit_reached"};
 let row:{grant_version:number}|null;
 if(a.action==="revoke"){
 row=await env.DB.prepare(`INSERT INTO ${table(kind)}(site_id,grant_version,session_id,session_version,state,actor_id,request_id,recorded_at_ms,expires_at_ms)
 SELECT g.site_id,g.grant_version+1,g.session_id,g.session_version,'revoked',?,?,?,g.expires_at_ms FROM ${table(kind)} g WHERE g.site_id=? AND g.session_id=? AND g.grant_version=? AND ${latest(kind)} AND g.state IN ('question','results') AND g.recorded_at_ms<=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING grant_version`).bind(actor.userId,a.requestId,now,site,a.sessionId,a.expectedGrantVersion,now,...f.values,...sf.args).first<{grant_version:number}>();
 }else{
 const question=a.action==="showQuestion";
 row=await env.DB.prepare(`INSERT INTO ${table(kind)}(site_id,grant_version,session_id,session_version,state,actor_id,request_id,recorded_at_ms,expires_at_ms)
 SELECT s.site_id,?+1,s.session_id,s.version,?,?,?, ?,${question?"s.closes_at_ms":"?"} FROM community_poll_sessions s WHERE s.site_id=? AND s.session_id=? AND s.version=? AND s.state=? AND s.opened_at_ms<=? ${question?"AND s.closes_at_ms>?":"AND s.closed_at_ms<=?"} AND ${connection("s")} AND COALESCE((SELECT max(grant_version) FROM ${table(kind)} WHERE site_id=s.site_id),0)=? AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING grant_version`).bind(a.expectedGrantVersion,question?"question":"results",actor.userId,a.requestId,now,...(question?[]:[now+3600000]),site,a.sessionId,a.sessionVersion,question?"open":"closed",now,now,Math.ceil(now/1000),a.expectedGrantVersion,...f.values,...sf.args).first<{grant_version:number}>();
 }
 if(row?.grant_version!==a.expectedGrantVersion+1)return {code:"conflict"};return {code:"ok",grant:await readGrant(env,site,actor,s,now,kind)};
 }catch{return {code:"storage_unavailable"};}
}
export type PollPublicScope={hostSiteId:string;hostname:string;requiresVerifiedDomain:boolean;creatorSlug?:string};
export type PollPublicProjection={mode:"question"|"results";question:string;options:string[];voteCount:number;counts:number[]|null;remainingMs:number;validForMs:number};
type PublicRow=PollResultRaw&{grant_state:"question"|"results";expires_at_ms:number};
export async function readPollPublic(env:Env,site:string,scope:PollPublicScope|undefined,now=Date.now(),kind:DisplayKind="public"):Promise<PollPublicProjection|null>{
 if(!displayReady(env,site,kind)||kind==="public"&&!scope)return null;
 try{const s=await schemas(env,kind);if(!s)return null;const sf=schemaFence(s);
 const q=await env.DB.prepare(`SELECT s.session_id,s.poll_id,s.poll_revision,s.state,s.opened_at_ms,s.closes_at_ms,s.closed_at_ms,p.question,p.options_json,g.state AS grant_state,g.expires_at_ms,
 (SELECT count(*) FROM community_poll_votes a WHERE a.site_id=s.site_id AND a.session_id=s.session_id) AS vote_count,
 ${[0,1,2,3].map(i=>`CASE WHEN g.state='results' THEN (SELECT count(*) FROM community_poll_votes a WHERE a.site_id=s.site_id AND a.session_id=s.session_id AND a.option_index=${i}) ELSE NULL END AS count${i}`).join(",")}
 FROM ${table(kind)} g JOIN community_poll_sessions s ON s.site_id=g.site_id AND s.session_id=g.session_id AND s.version=g.session_version JOIN community_poll_draft_revisions p ON p.site_id=s.site_id AND p.poll_id=s.poll_id AND p.revision=s.poll_revision
 WHERE g.site_id=? AND ${latest(kind)} AND g.expires_at_ms>? AND g.recorded_at_ms<=? AND ((g.state='question' AND s.state='open' AND s.closes_at_ms>?) OR (g.state='results' AND s.state='closed')) AND ${connection("s")} AND EXISTS(SELECT 1 FROM sites own WHERE own.id=s.site_id AND own.status='active'${scope?.creatorSlug?" AND own.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=own.id AND action='creator.register')":""})${scope?.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":""} AND ${sf.sql}`).bind(site,now,now,now,Math.ceil(now/1000),...(scope?.creatorSlug?[scope?.creatorSlug]:[]),...(scope?.requiresVerifiedDomain?[scope!.hostname,scope!.hostSiteId]:[]),...sf.args).first<PublicRow>();
 if(!q||!int(q.expires_at_ms,now+1,now+3600000))return null;const r=projectPollResult(q,now);if(!r||q.grant_state==="question"&&r.state!=="open"||q.grant_state==="results"&&r.state!=="closed")return null;
 return {mode:q.grant_state,question:r.question,options:r.options,voteCount:r.voteCount,counts:r.counts,remainingMs:q.grant_state==="question"?Math.min(600000,q.closes_at_ms-now):0,validForMs:Math.min(kind==="overlay"?20000:15000,q.expires_at_ms-now)};
 }catch{return null;}
}

export const readPollOverlayAdmin=(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now())=>readPollPublicAdmin(env,site,actor,now,"overlay");
export const mutatePollOverlayGrant=(env:Env,site:string,actor:ManagedLifecycleActor,a:PollPublicAction,now=Date.now())=>mutatePollPublicGrant(env,site,actor,a,now,"overlay");
/** Called only inside existing verified OBS capability-token route. */
export const readPollOverlay=(env:Env,site:string,now=Date.now())=>readPollPublic(env,site,undefined,now,"overlay");
