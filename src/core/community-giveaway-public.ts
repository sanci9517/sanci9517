/** Separate optional public anonymous giveaway result. The selected Twitch
 * login remains private; canonical winner publication is never mutated. */
import type {Env as BaseEnv} from "../types/env";
import type {ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";
import {managedGiveawayDrawReady,readManagedGiveawayDrawSchemas} from "./community-giveaway-draw";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {retentionMs} from "./community-participation";
type Env=BaseEnv&ManagedCommunityFlags;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,hex=/^[a-f0-9]{64}$/u;
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export type GiveawayPublicAction={action:"show";roundId:string;drawNumber:number;expectedVersion:string;expectedGrantVersion:number;requestId:string}|{action:"revoke";expectedGrantVersion:number;requestId:string};
export function validGiveawayPublicAction(v:unknown):v is GiveawayPublicAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as GiveawayPublicAction,k=Object.keys(v).sort().join(",");
 if(typeof a.requestId!=="string"||!uuid.test(a.requestId)||!int(a.expectedGrantVersion,0,999))return false;
 return a.action==="revoke"?k==="action,expectedGrantVersion,requestId"&&a.expectedGrantVersion>0:a.action==="show"&&k==="action,drawNumber,expectedGrantVersion,expectedVersion,requestId,roundId"&&typeof a.roundId==="string"&&uuid.test(a.roundId)&&int(a.drawNumber,1,500)&&typeof a.expectedVersion==="string"&&hex.test(a.expectedVersion);
}
const profile=[
 ["table","community_giveaway_public_grants","899e664bc664fd9c25ec413ae7a29840244cb031f67043352411c526c20bfbb9"],
 ["trigger","community_giveaway_public_grants_guard","5033b4451f1e1ed0cd5df9c1e075d5635221d3f64caf03bfc18bcfdf7d7288cd"],
 ["trigger","community_giveaway_public_grants_immutable_delete","3e196924519d03c761fdb9dfac15b9ea72f34aaa0080e21cc6de043872d7d7ee"],
 ["trigger","community_giveaway_public_grants_immutable_update","8d2a6a711dfac64cd3ff1b874978ba1a39bd3fc48a4d77b99454c093a5d0c797"],
 ["index","community_giveaway_public_grants_time","4fa7f9170694e50192152af3d074c4f326307c934ccea730687b6aecb45d51d5"]
] as const;
const overlayProfile=[
 ["table","community_giveaway_overlay_grants","31fd992fa0f218743d90473be23435a6246ac3653a0ce4cdde2e04b682b72cbb"],
 ["trigger","community_giveaway_overlay_grants_guard","5cb79e7cacdf777782c48ee6b45b62e32d45c49118b734f7a83c54fd9ca1dae5"],
 ["trigger","community_giveaway_overlay_grants_immutable_delete","ff5e671606645816f3767e4680de012a85552938c1dc118e4c95f4bcc3bde70e"],
 ["trigger","community_giveaway_overlay_grants_immutable_update","b9d6741567921ad2518d90f57d67d2254a36f940ff26efbcebe5178ebb83fd10"],
 ["index","community_giveaway_overlay_grants_time","bc43bb217554bf562a3b7404a016ac277912ba7c4a65041bb4baa9b5d4db0a0e"]
] as const;
type DisplayKind="public"|"overlay";
const table=(k:DisplayKind)=>k==="overlay"?"community_giveaway_overlay_grants":"community_giveaway_public_grants";
type Schema={type:string;name:string;sql:string};
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
async function schemas(env:Env,k:DisplayKind){
 const selected=k==="overlay"?overlayProfile:profile;
 try{const base=await readManagedGiveawayDrawSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?) ORDER BY name").bind(...selected.map(x=>x[1])).all<Schema>();if(r.results.length!==selected.length)return null;
 for(let i=0;i<selected.length;i++){const p=selected[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}
}
const schemaFence=(s:Schema[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
export const giveawayPublicReady=(env:Env,site:string)=>managedGiveawayDrawReady(env,site)&&env.CREATOR_COMMUNITY_GIVEAWAY_PUBLIC_READY==="enabled";
export const giveawayOverlayReady=(env:Env,site:string)=>managedGiveawayDrawReady(env,site)&&env.CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY==="enabled";
const ready=(env:Env,site:string,k:DisplayKind)=>k==="overlay"?giveawayOverlayReady(env,site):giveawayPublicReady(env,site);
type Draw={roundId:string;drawId:string;title:string;drawNumber:number;eligibleCount:number;candidateCount:number;drawnAt:number;connectionId:string;generation:string;channelId:string;grantExpiresAt:string};
const keys=["roundId","drawId","title","drawNumber","eligibleCount","candidateCount","drawnAt","connectionId","generation","channelId","grantExpiresAt"] as const satisfies readonly(keyof Draw)[];
type PublicScope={hostSiteId:string;hostname:string;requiresVerifiedDomain:boolean;creatorSlug?:string};
function selection(env:Env,site:string,now:number,s:Schema[],actor?:ManagedLifecycleActor,scope?:PublicScope){
 const f=actor?managedLifecycleRequestFence(env,site,actor,now):{sql:"1=1",values:[] as string[]},sf=schemaFence(s);
 return {sql:`SELECT r.id AS roundId,m.draw_id AS drawId,r.title,m.draw_number AS drawNumber,s.eligible_count AS eligibleCount,m.candidate_count AS candidateCount,m.drawn_at AS drawnAt,t.id AS connectionId,g.generation AS generation,t.broadcaster_id AS channelId,t.access_token_expires_at AS grantExpiresAt
 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN community_rounds r ON r.id=(SELECT x.id FROM community_rounds x JOIN community_round_authoring_audit a ON a.site_id=x.site_id AND a.round_id=x.id AND a.action='close' WHERE x.site_id=t.site_id AND x.kind='giveaway' AND x.rehearsal=0 AND x.status='closed' AND a.connection_id=t.id AND a.channel_id=t.broadcaster_id AND a.channel_generation=g.generation ORDER BY x.closed_at DESC,x.rowid DESC LIMIT 1)
 JOIN community_round_options o ON o.round_id=r.id AND o.capacity=500 AND o.required_role='all'
 JOIN community_giveaway_snapshots s ON s.round_id=r.id AND s.closed_at=r.closed_at
 JOIN community_round_authoring_audit close ON close.site_id=r.site_id AND close.round_id=r.id AND close.action='close' AND close.effect_id=s.snapshot_id AND close.connection_id=t.id AND close.channel_id=t.broadcaster_id AND close.channel_generation=g.generation
 JOIN community_giveaway_managed_draws m ON m.site_id=r.site_id AND m.round_id=r.id AND m.draw_number=(SELECT max(x.draw_number) FROM community_giveaway_managed_draws x WHERE x.site_id=r.site_id AND x.round_id=r.id) AND m.snapshot_id=s.snapshot_id AND m.connection_id=t.id AND m.channel_generation=g.generation AND m.channel_id=t.broadcaster_id
 JOIN community_draws d ON d.id=m.draw_id AND d.round_id=r.id AND d.participant_id=m.participant_id AND d.drawn_at=m.drawn_at
 JOIN community_giveaway_draw_audit a ON a.draw_id=m.draw_id AND a.round_id=r.id AND a.draw_number=m.draw_number AND a.algorithm='sha256-rejection-v1' AND a.seed=m.seed AND a.snapshot_digest=m.snapshot_digest AND a.candidate_digest=m.candidate_digest AND a.candidate_count=m.candidate_count AND a.selected_index=m.selected_index
 WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND r.opened_at IS NOT NULL AND m.drawn_at<=? AND r.closed_at>=? AND s.eligible_count=(SELECT count(*) FROM community_giveaway_snapshot_entries e WHERE e.round_id=r.id) AND m.draw_number=(SELECT count(*) FROM community_draws x WHERE x.round_id=r.id) AND m.draw_number=(SELECT count(*) FROM community_giveaway_managed_draws x WHERE x.round_id=r.id AND x.site_id=r.site_id)
 AND EXISTS(SELECT 1 FROM sites own WHERE own.id=r.site_id AND own.status='active'${scope?.creatorSlug?" AND own.slug=? AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=own.id AND action='creator.register')":""})${scope?.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains d JOIN sites h ON h.id=d.site_id WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL AND h.status='active')":""}
 AND ${f.sql} AND ${sf.sql} LIMIT 1`,args:[site,Math.ceil(now/1000),now,now-retentionMs,...(scope?.creatorSlug?[scope.creatorSlug]:[]),...(scope?.requiresVerifiedDomain?[scope.hostname,scope.hostSiteId]:[]),...f.values,...sf.args]};
}
function valid(r:Draw,now:number){
 return uuid.test(r.roundId)&&uuid.test(r.drawId)&&typeof r.title==="string"&&r.title.length>0&&r.title.length<=100&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(r.title)&&int(r.eligibleCount,1,500)&&int(r.drawNumber,1,r.eligibleCount)&&r.candidateCount===r.eligibleCount-r.drawNumber+1&&int(r.drawnAt,0,now)&&Number.isFinite(Date.parse(r.grantExpiresAt))&&Date.parse(r.grantExpiresAt)>now;
}
const version=(site:string,actor:ManagedLifecycleActor,r:Draw)=>hashText(JSON.stringify([site,actor.userId,actor.sessionHash,actor.host?.origin,...keys.map(k=>r[k])]));
type Grant={grant_version:number;round_id:string;draw_id:string;draw_number:number;state:"show"|"revoked";expires_at:number;recorded_at:number};
function validGrant(g:Grant){return int(g.grant_version,1,1000)&&uuid.test(g.round_id)&&uuid.test(g.draw_id)&&int(g.draw_number,1,500)&&["show","revoked"].includes(g.state)&&int(g.expires_at,0,Number.MAX_SAFE_INTEGER)&&int(g.recorded_at,0,Number.MAX_SAFE_INTEGER);}
const latest=(k:DisplayKind)=>`g.grant_version=(SELECT max(x.grant_version) FROM ${table(k)} x WHERE x.site_id=g.site_id)`;
async function currentGrant(env:Env,site:string,actor:ManagedLifecycleActor,now:number,s:Schema[],k:DisplayKind){const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(s);return env.DB.prepare(`SELECT grant_version,round_id,draw_id,draw_number,state,expires_at,recorded_at FROM ${table(k)} g WHERE g.site_id=? AND ${latest(k)} AND ${f.sql} AND ${sf.sql}`).bind(site,...f.values,...sf.args).first<Grant>();}
export async function readGiveawayPublicAdmin(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now(),k:DisplayKind="public"){
 if(!ready(env,site,k))return {code:"disabled"};if(!actor.host||!actor.userId||!actor.sessionHash||!int(now,0,Number.MAX_SAFE_INTEGER))return {code:"authorization_changed"};
 try{const s=await schemas(env,k);if(!s)return {code:"schema_unavailable"};const q=selection(env,site,now,s,actor),r=await env.DB.prepare(q.sql).bind(...q.args).first<Draw>(),g=await currentGrant(env,site,actor,now,s,k);if(r&&!valid(r,now)||g&&!validGrant(g))return {code:"storage_unavailable"};
 return {code:"ok",target:r?{roundId:r.roundId,title:r.title,drawNumber:r.drawNumber,eligibleCount:r.eligibleCount,version:await version(site,actor,r)}:null,grant:g?{version:g.grant_version,state:g.state,drawNumber:g.draw_number,expiresAtMs:g.expires_at,visible:!!r&&r.drawId===g.draw_id&&g.state==="show"&&g.expires_at>now}:null};}catch{return {code:"storage_unavailable"};}
}
export async function mutateGiveawayPublicGrant(env:Env,site:string,actor:ManagedLifecycleActor,a:GiveawayPublicAction,now=Date.now(),k:DisplayKind="public"){
 if(!ready(env,site,k))return {code:"disabled"};if(!validGiveawayPublicAction(a)||!actor.host||!actor.userId||actor.userId.length>128||!actor.sessionHash||!int(now,0,Number.MAX_SAFE_INTEGER-3600000))return {code:"invalid"};
 try{const s=await schemas(env,k);if(!s)return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,site,actor,now),sf=schemaFence(s);let row:{grant_version:number}|null;
 if(a.action==="revoke"){row=await env.DB.prepare(`INSERT INTO ${table(k)}(site_id,grant_version,round_id,draw_id,draw_number,state,actor_id,request_id,recorded_at,expires_at)
 SELECT g.site_id,g.grant_version+1,g.round_id,g.draw_id,g.draw_number,'revoked',?,?,?,g.expires_at FROM ${table(k)} g WHERE g.site_id=? AND g.grant_version=? AND g.state='show' AND g.recorded_at<=? AND ${latest(k)} AND ${f.sql} AND ${sf.sql} ON CONFLICT DO NOTHING RETURNING grant_version`).bind(actor.userId,a.requestId,now,site,a.expectedGrantVersion,now,...f.values,...sf.args).first<{grant_version:number}>();}
 else{const q=selection(env,site,now,s,actor),r=await env.DB.prepare(q.sql).bind(...q.args).first<Draw>();if(!r||!valid(r,now)||r.roundId!==a.roundId||r.drawNumber!==a.drawNumber||await version(site,actor,r)!==a.expectedVersion)return {code:"conflict"};
 const commit=Date.now();if(!int(commit,now,Number.MAX_SAFE_INTEGER-3600000)||!ready(env,site,k))return {code:"conflict"};const final=selection(env,site,commit,s,actor);
 row=await env.DB.prepare(`INSERT INTO ${table(k)}(site_id,grant_version,round_id,draw_id,draw_number,state,actor_id,request_id,recorded_at,expires_at)
 SELECT ?,?+1,?,?,?,'show',?,?,?,? WHERE EXISTS(SELECT 1 FROM (${final.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")}) AND COALESCE((SELECT max(grant_version) FROM ${table(k)} WHERE site_id=?),0)=? AND (SELECT count(*) FROM ${table(k)} WHERE site_id=? AND recorded_at>=?)<10 AND (SELECT count(*) FROM ${table(k)} WHERE site_id=? AND recorded_at>=?)<100 ON CONFLICT DO NOTHING RETURNING grant_version`).bind(site,a.expectedGrantVersion,r.roundId,r.drawId,r.drawNumber,actor.userId,a.requestId,commit,commit+3600000,...final.args,...keys.map(k=>r[k]),site,a.expectedGrantVersion,site,commit-60000,site,commit-86400000).first<{grant_version:number}>();}
 return row?.grant_version===a.expectedGrantVersion+1?{code:"ok",grantVersion:row.grant_version,action:a.action}:{code:"conflict"};}catch{return {code:"storage_unavailable"};}
}
export type GiveawayPublicProjection={title:string;drawNumber:number;eligibleCount:number;remainingCount:number;validForMs:number};
export async function readGiveawayPublic(env:Env,site:string,scope:PublicScope|undefined,now=Date.now(),k:DisplayKind="public"):Promise<GiveawayPublicProjection|null>{
 if(!ready(env,site,k)||k==="public"&&!scope||!int(now,0,Number.MAX_SAFE_INTEGER-3600000))return null;
 try{const s=await schemas(env,k);if(!s)return null;const q=selection(env,site,now,s,undefined,scope);const r=await env.DB.prepare(`SELECT q.*,g.expires_at AS expiresAt FROM (${q.sql}) q JOIN ${table(k)} g ON g.site_id=? AND g.round_id=q.roundId AND g.draw_id=q.drawId AND g.draw_number=q.drawNumber WHERE ${latest(k)} AND g.state='show' AND g.recorded_at<=? AND g.expires_at>?`).bind(...q.args,site,now,now).first<Draw&{expiresAt:number}>();if(!r||!valid(r,now)||!int(r.expiresAt,now+1,now+3600000))return null;return {title:r.title,drawNumber:r.drawNumber,eligibleCount:r.eligibleCount,remainingCount:r.eligibleCount-r.drawNumber,validForMs:Math.min(k==="overlay"?20000:15000,r.expiresAt-now)};}catch{return null;}
}

export const readGiveawayOverlayAdmin=(env:Env,site:string,actor:ManagedLifecycleActor,now=Date.now())=>readGiveawayPublicAdmin(env,site,actor,now,"overlay");
export const mutateGiveawayOverlayGrant=(env:Env,site:string,actor:ManagedLifecycleActor,a:GiveawayPublicAction,now=Date.now())=>mutateGiveawayPublicGrant(env,site,actor,a,now,"overlay");
export const readGiveawayOverlay=(env:Env,site:string,now=Date.now())=>readGiveawayPublic(env,site,undefined,now,"overlay");
