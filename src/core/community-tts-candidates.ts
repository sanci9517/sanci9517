/** Explicit signed !tts request admission. Stores a short-lived private
 * candidate for human review, never speech, chat reply, spend or publication. */
import type {Env} from "../types/env";
import {ttsAdmissionReady,readTtsAdmissionAdmin,readPermittedTtsAdmission,readTtsAdmissionSchemas} from "./community-tts-admission";
import {previewTtsText} from "./community-tts-draft";
import {managedModerationActivationCTEs,type ManagedCommandActivation} from "./twitch-managed-bot-command-activation";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedLoyaltyReady} from "./twitch-managed-bot-loyalty-capability";
import {CHATBOT_POINTS_BALANCE_LIMIT} from "./chatbot-loyalty";
import {managedCostHoldStoragePresent,managedSpendableBalanceSql,managedSpendableBalanceArgs} from "./twitch-managed-bot-cost-command-capability";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import type {QuizSchemaObject} from "./community-quiz-drafts";
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u,uid=/^[1-9]\d{0,31}$/u,id=/^[A-Za-z0-9_-]{1,128}$/u;
export const ttsCandidateReady=(env:Env,site:string)=>ttsAdmissionReady(env,site)&&env.CREATOR_TTS_COMMAND_CANDIDATE_READY==="enabled";
const profile=[
 ["index","community_tts_candidate_global_time","741fe228cc87de0bdbf518ce864e8573e30664404211dc2b400c760ccb218b5b"],
 ["trigger","community_tts_candidate_guard","7f3ec37d282dbac9712ce76e418e11845fcb98af09858e81d1ad46b4a5065fc4"],
 ["trigger","community_tts_candidate_immutable_delete","f58dbccb0b6fe5a9a7f6e360e3ff823b63077ccbd92fb900cd767033bb50a412"],
 ["trigger","community_tts_candidate_immutable_update","96de48eb05873c865da28d529b9e4f65a7f7284589b7be14dd4b0ce053f049a3"],
 ["index","community_tts_candidate_site_time","e906212664e645364a4307b6c64d8d0fa048b81f072d6105a5d54c52194a6c4e"],
 ["index","community_tts_candidate_viewer_time","faa313df95ba1771a4bff4e4df733bd3dd83b56dd1a5665f88d744ec764eb7fd"],
 ["table","community_tts_candidates","57cbc38250d8f3244bd96c3bdd03c64c333f5e7a27e7cae9c144daca5adb791d"]
] as const;
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
export async function readTtsCandidateSchemas(env:Env){try{const base=await readTtsAdmissionSchemas(env);if(!base)return null;const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?) ORDER BY name").bind(...profile.map(x=>x[1])).all<QuizSchemaObject>();if(r.results.length!==profile.length)return null;for(let i=0;i<profile.length;i++){const p=profile[i],s=r.results[i];if(s.type!==p[0]||s.name!==p[1]||typeof s.sql!=="string"||await hashText(s.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])return null;}return [...base,...r.results];}catch{return null;}}
const sfence=(s:QuizSchemaObject[])=>({sql:"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.type=json_extract(j.value,'$.type') AND m.name=json_extract(j.value,'$.name') AND m.sql=json_extract(j.value,'$.sql')))",args:[JSON.stringify(s)]});
export async function maybeQueueSignedTtsCommand(env:Env,active:ManagedCommandActivation,event:TwitchChatbotInboundEvent,deliveryId:string,argsText:string,clock:()=>number=Date.now){
 const now=clock(),registration=active.registration,site=registration.siteId;
 if(!ttsCandidateReady(env,site)||!event.verified||event.platform!=="twitch"||event.siteId!==site||event.channelId!==registration.channelUserId||event.userId===registration.botUserId||!uid.test(event.userId)||!id.test(event.messageId)||!id.test(deliveryId)||(event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||!int(event.occurredAtMs,active.activatedAtMs,now)||now-event.occurredAtMs>15000)return false;
 try{const s=await readTtsCandidateSchemas(env);if(!s)return false;const grant=await readPermittedTtsAdmission(env,site,event.channelId,now);if(!grant||grant.connectionId!==registration.channelConnectionId||grant.channelGeneration!==registration.channelGeneration||!grant.profile.sources.includes("command")||grant.profile.minLevel!==0)return false;
 const roles=new Set<string>(["viewer",...(event.userId===event.channelId?["owner"]:[]),...event.badges.filter(x=>["moderator","subscriber","vip","founder"].includes(x))]);if(!grant.profile.roles.some(r=>roles.has(r)))return false;
 const preview=previewTtsText(argsText,grant.profile);if(!preview.ok)return false;
 let balanceSql="1",balanceArgs:readonly unknown[]=[];if(grant.profile.minPoints>0){if(!active.loyalty||!managedLoyaltyReady(env))return false;const holds=await managedCostHoldStoragePresent(env.DB);if(holds===undefined)return false;balanceSql="("+managedSpendableBalanceSql(holds)+") BETWEEN ? AND ? AND "+(holds?"EXISTS":"NOT EXISTS")+"(SELECT 1 FROM sqlite_master WHERE type='table' AND name='twitch_managed_chatbot_cost_holds')";balanceArgs=[...managedSpendableBalanceArgs(holds,site,event.userId),grant.profile.minPoints,CHATBOT_POINTS_BALANCE_LIMIT];}
 const commit=clock();if(!int(commit,now,event.occurredAtMs+15000)||commit>=grant.expiresAtMs||!ttsCandidateReady(env,site))return false;const activation=managedModerationActivationCTEs(active,commit);if(!activation)return false;const f=managedLifecycleRequestFence(env,site,grant.actor,commit),sf=sfence(s),deliveryHash=await hashText(JSON.stringify(["tts-candidate-delivery-v1",site,deliveryId])),candidateId=crypto.randomUUID();
 const row=await env.DB.prepare(`WITH ${activation.ctes} INSERT INTO community_tts_candidates(site_id,candidate_id,admission_version,draft_version,channel_id,viewer_id,message_id,delivery_hash,source,candidate_text,occurred_at_ms,recorded_at_ms,expires_at_ms) SELECT ?,?,?,?,?,?,?,?,'command',?,?,?,? WHERE EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND ${f.sql} AND ${sf.sql} AND ${balanceSql} AND EXISTS(SELECT 1 FROM community_tts_admission_grants g WHERE g.site_id=? AND g.version=? AND g.draft_version=? AND g.state='admitted' AND g.actor_id=? AND g.actor_session_hash=? AND g.actor_origin=? AND g.expires_at_ms>? AND g.version=(SELECT max(x.version) FROM community_tts_admission_grants x WHERE x.site_id=g.site_id)) ON CONFLICT DO NOTHING RETURNING candidate_id`).bind(...activation.values,site,candidateId,grant.version,grant.draftVersion,event.channelId,event.userId,event.messageId,deliveryHash,preview.text,event.occurredAtMs,commit,commit+900000,...f.values,...sf.args,...balanceArgs,site,grant.version,grant.draftVersion,grant.actor.userId,grant.actor.sessionHash,grant.actor.host!.origin,commit).first<{candidate_id:string}>();return row?.candidate_id===candidateId;
 }catch{return false;}
}
/** Private active queue read; no user names or public content. Expired and
 * revoked candidates are never returned even before retention purge. */
export async function readTtsCandidatesAdmin(env:Env,site:string,a:ManagedLifecycleActor,now=Date.now()){
 if(!ttsCandidateReady(env,site))return {code:"disabled"};if(!a.host||!a.userId||!a.sessionHash)return {code:"authorization_changed"};
 try{const s=await readTtsCandidateSchemas(env);if(!s)return {code:"schema_unavailable"};const state=await readTtsAdmissionAdmin(env,site,a,now);if(state.code!=="ok")return {code:"storage_unavailable"};const g=state.grant;if(!g?.active)return {code:"ok",candidates:[]};const f=managedLifecycleRequestFence(env,site,a,now),sf=sfence(s);
 const q=await env.DB.prepare(`SELECT candidate_id,viewer_id,candidate_text,recorded_at_ms,expires_at_ms FROM community_tts_candidates WHERE site_id=? AND admission_version=? AND draft_version=? AND expires_at_ms>? AND ${f.sql} AND ${sf.sql} AND EXISTS(SELECT 1 FROM community_tts_admission_grants g WHERE g.site_id=? AND g.version=? AND g.draft_version=? AND g.state='admitted' AND g.expires_at_ms>? AND g.version=(SELECT max(x.version) FROM community_tts_admission_grants x WHERE x.site_id=g.site_id) AND g.draft_version=(SELECT max(d.version) FROM community_tts_profile_drafts d WHERE d.site_id=g.site_id)) ORDER BY recorded_at_ms,candidate_id LIMIT 21`).bind(site,g.version,g.draftVersion,now,...f.values,...sf.args,site,g.version,g.draftVersion,now).all<{candidate_id:string;viewer_id:string;candidate_text:string;recorded_at_ms:number;expires_at_ms:number}>();if(q.results.length>20||q.results.some(r=>!uuid.test(r.candidate_id)||!uid.test(r.viewer_id)||typeof r.candidate_text!=="string"||[...r.candidate_text].length>160||!int(r.recorded_at_ms,0,now)||r.expires_at_ms!==r.recorded_at_ms+900000))return {code:"storage_unavailable"};return {code:"ok",candidates:q.results.map(r=>({candidateId:r.candidate_id,viewerId:r.viewer_id,text:r.candidate_text,recordedAtMs:r.recorded_at_ms,expiresAtMs:r.expires_at_ms}))};
 }catch{return {code:"storage_unavailable"};}
}
