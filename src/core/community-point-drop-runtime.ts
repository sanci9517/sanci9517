/** Reviewed virtual point-drop runtime. Current exact managed activation and
 * the signed own-channel chat projection are mandatory; no viewer-controlled
 * amount/target, cash, Twitch points, chat send, provider mutation or retries. */
import type {Env} from "../types/env";
import {pointDropDraftCapability,readPointDropDrafts} from "./community-point-drop-drafts";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {readManagedCommandActivation,managedModerationActivationCTEs,managedCommandBindingMatches,managedCommandRuntimeAvailability,managedCostCommandEpochOriginal,type ManagedCommandActivation} from "./twitch-managed-bot-command-activation";
import {managedLoyaltyReady} from "./twitch-managed-bot-loyalty-capability";
import {CHATBOT_POINTS_BALANCE_LIMIT,CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT} from "./chatbot-loyalty";
import {chatbotCommandRoot,normalizeChatbotPrefix,parseChatbotCommand} from "./chatbot-commands";
import {parseChatbotViewerRewardCommand} from "./chatbot-viewer-rewards";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u, ID=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^[1-9]\d{0,31}$/u;
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const version=(n:unknown)=>int(n,1,Number.MAX_SAFE_INTEGER);
const exact=(v:unknown,keys:string[])=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k));
export type DropSessionAction={operation:"launch";sessionId:string;requestId:string;draftId:string;expectedDraftRevision:number;expectedActivationVersion:number;expectedActivationDraftRevision:number;expectedPrefix:string}|{operation:"stop";sessionId:string;requestId:string;expectedSessionRevision:1}|{operation:"showOverlay"|"hideOverlay"|"showPublic"|"hidePublic";sessionId:string;requestId:string;expectedSessionRevision:1|2};
export function validDropSessionAction(v:unknown):v is DropSessionAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const a=v as DropSessionAction;if(typeof a.sessionId!=="string"||!UUID.test(a.sessionId)||typeof a.requestId!=="string"||!UUID.test(a.requestId))return false;
 if(a.operation==="stop")return exact(v,["operation","sessionId","requestId","expectedSessionRevision"])&&a.expectedSessionRevision===1;
 if(a.operation==="showOverlay"||a.operation==="hideOverlay"||a.operation==="showPublic"||a.operation==="hidePublic")return exact(v,["operation","sessionId","requestId","expectedSessionRevision"])&&(a.expectedSessionRevision===1||(a.operation==="hideOverlay"||a.operation==="hidePublic")&&a.expectedSessionRevision===2);
 return a.operation==="launch"&&exact(v,["operation","sessionId","requestId","draftId","expectedDraftRevision","expectedActivationVersion","expectedActivationDraftRevision","expectedPrefix"])&&typeof a.draftId==="string"&&UUID.test(a.draftId)&&int(a.expectedDraftRevision,1,2147483647)&&version(a.expectedActivationVersion)&&version(a.expectedActivationDraftRevision)&&normalizeChatbotPrefix(a.expectedPrefix)!==null;
}
export function pointDropRuntimeReady(env:Env,siteId:string){return env.TWITCH_MANAGED_BOT_POINT_DROP_READY==="enabled"&&pointDropDraftCapability(env,siteId)&&managedLoyaltyReady(env)&&managedCommandRuntimeAvailability(env)==="ready";}
const objects=["community_point_drop_sessions","community_point_drop_sessions_current","community_point_drop_sessions_global_day","community_point_drop_sessions_site_day","community_point_drop_claims","community_point_drop_session_launch_guard","community_point_drop_session_stop_guard","community_point_drop_claim_guard","community_point_drop_claim_award","community_point_drop_claim_immutable"];
async function schemaReady(env:Env){try{const r=await env.DB.prepare("SELECT name FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?,?,?,?)").bind(...objects).all<{name:string}>();return r.results.length===objects.length&&objects.every(n=>r.results.some(x=>x.name===n));}catch{return false;}}
type DisplayKind="overlay"|"public";
const displayTable=(kind:DisplayKind)=>kind==="overlay"?"community_point_drop_overlay_grants":"community_point_drop_public_grants";
const displayFlag=(env:Env,siteId:string,kind:DisplayKind)=>(kind==="overlay"?env.TWITCH_MANAGED_BOT_POINT_DROP_OVERLAY_READY:env.TWITCH_MANAGED_BOT_POINT_DROP_PUBLIC_READY)==="enabled"&&pointDropRuntimeReady(env,siteId);
export const publicPointDropReady=(env:Env,siteId:string)=>displayFlag(env,siteId,"public");
async function displaySchemaReady(env:Env,kind:DisplayKind){try{const base=kind==="overlay"?"community_point_drop_overlay_":"community_point_drop_public_";const r=await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN (?,?,?)").bind(base+"grants",base+"grant_guard",base+"revoke_guard").first<{n:number}>();return r?.n===3;}catch{return false;}}
function validActive(env:Env,siteId:string,a:ManagedCommandActivation|null):a is ManagedCommandActivation{return !!a&&!!a.loyalty&&a.registration.siteId===siteId&&managedCommandBindingMatches(env,a.registration)&&managedCostCommandEpochOriginal(a)&&pointDropRuntimeReady(env,siteId);}
function collision(a:ManagedCommandActivation,trigger:string){return a.config.commands.some(c=>chatbotCommandRoot(c.trigger)===trigger||c.aliases.includes(trigger))||!!parseChatbotViewerRewardCommand(a.config.prefix+trigger);}
type Raw={session_id:string;draft_id:string;draft_revision:number;revision:number;state:"open"|"stopped";channel_connection_id:string;broadcaster_id:string;bot_user_id:string;attempt_id:string;registration_version:number;activation_version:number;activation_draft_revision:number;channel_generation:string;operator_generation:string;title:string;prefix:string;claim_trigger:string;amount:number;duration_seconds:number;max_claims:number;audience:"viewer"|"subscriber";daily_cap:number;starts_at_ms:number;ends_at_ms:number;launched_at_ms:number;stopped_at_ms:number|null;claimed:number};
type SessionView={overlayState?:"hidden"|"visible"|"revoked";publicState?:"hidden"|"visible"|"revoked";sessionId:string;draftId:string;draftRevision:number;revision:number;state:"scheduled"|"open"|"expired"|"stopped"|"unavailable";title:string;command:string;amount:number;maxClaims:number;claimed:number;audience:"viewer"|"subscriber";startsAtMs:number;endsAtMs:number};
type LaunchContext={activationVersion:number;activationDraftRevision:number;prefix:string;dailyCap:number};
type Result={code:"ok";sessions:SessionView[];launch:LaunchContext|null;overlayReady?:boolean;publicReady?:boolean}|{code:"ok";session:SessionView}|{code:"disabled"|"schema_unavailable"|"not_ready"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"};
const select="SELECT s.session_id,s.draft_id,s.draft_revision,s.revision,s.state,s.channel_connection_id,s.broadcaster_id,s.bot_user_id,s.attempt_id,s.registration_version,s.activation_version,s.activation_draft_revision,s.channel_generation,s.operator_generation,s.title,s.prefix,s.claim_trigger,s.amount,s.duration_seconds,s.max_claims,s.audience,s.daily_cap,s.starts_at_ms,s.ends_at_ms,s.launched_at_ms,s.stopped_at_ms,(SELECT count(*) FROM community_point_drop_claims c WHERE c.site_id=s.site_id AND c.session_id=s.session_id) AS claimed FROM community_point_drop_sessions s";
function bindingMatches(s:Raw,a:ManagedCommandActivation|null){return !!a&&a.registration.attemptId===s.attempt_id&&a.registration.version===s.registration_version&&a.registration.channelConnectionId===s.channel_connection_id&&a.registration.channelUserId===s.broadcaster_id&&a.registration.botUserId===s.bot_user_id&&a.registration.channelGeneration===s.channel_generation&&a.registration.operatorGeneration===s.operator_generation&&a.activationVersion===s.activation_version&&a.draftRevision===s.activation_draft_revision&&a.config.prefix===s.prefix&&a.loyalty?.dailyCap===s.daily_cap;}
function project(s:Raw,a:ManagedCommandActivation|null,at:number):SessionView|null{
 if(!UUID.test(s.session_id)||!UUID.test(s.draft_id)||!version(s.draft_revision)||!int(s.revision,1,2)||!["open","stopped"].includes(s.state)||!normalizeChatbotPrefix(s.prefix)||!/^[a-z][a-z0-9_-]{1,23}$/u.test(s.claim_trigger)||typeof s.title!=="string"||[...s.title].length<1||[...s.title].length>64||!int(s.amount,1,100)||!int(s.max_claims,1,100)||!int(s.claimed,0,s.max_claims)||!["viewer","subscriber"].includes(s.audience)||!int(s.starts_at_ms,0,Number.MAX_SAFE_INTEGER)||!int(s.ends_at_ms,s.starts_at_ms+60000,s.starts_at_ms+600000))return null;
 const state=s.state==="stopped"?"stopped":at>=s.ends_at_ms?"expired":!bindingMatches(s,a)?"unavailable":at<s.starts_at_ms?"scheduled":"open";
 return {sessionId:s.session_id,draftId:s.draft_id,draftRevision:s.draft_revision,revision:s.revision,state,title:s.title,command:s.prefix+s.claim_trigger,amount:s.amount,maxClaims:s.max_claims,claimed:s.claimed,audience:s.audience,startsAtMs:s.starts_at_ms,endsAtMs:s.ends_at_ms};
}
export async function readPointDropSessions(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Result>{
 if(!pointDropDraftCapability(env,siteId))return {code:"disabled"};
 try{if(!actor||!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
 const active=pointDropRuntimeReady(env,siteId)?await readManagedCommandActivation(env.DB,siteId,now):null,a=validActive(env,siteId,active)?active:null,f=managedLifecycleRequestFence(env,siteId,actor,now);
 const rows=await env.DB.prepare(select+" WHERE s.site_id=? AND "+f.sql+" ORDER BY CASE WHEN s.state='open' AND s.ends_at_ms>? THEN 0 ELSE 1 END,s.launched_at_ms DESC,s.session_id LIMIT 20").bind(siteId,...f.values,now).all<Raw>();
 const sessions=rows.results.map(s=>project(s,a,now));if(sessions.some(s=>!s))return {code:"storage_unavailable"};
 const displayAvailability:{overlayReady?:boolean;publicReady?:boolean}={};
 for(const kind of ["overlay","public"] as const){if(!await displaySchemaReady(env,kind))continue;const grants=await env.DB.prepare("SELECT session_id,state FROM "+displayTable(kind)+" WHERE site_id=? AND "+f.sql+" ORDER BY granted_at_ms DESC LIMIT 200").bind(siteId,...f.values).all<{session_id:string;state:string}>();for(const session of sessions as SessionView[]){const g=grants.results.find(x=>x.session_id===session.sessionId);session[kind==="overlay"?"overlayState":"publicState"]=g?.state==="visible"?"visible":g?.state==="revoked"?"revoked":"hidden";}displayAvailability[kind==="overlay"?"overlayReady":"publicReady"]=!!a&&displayFlag(env,siteId,kind);}
 return {code:"ok",sessions:sessions as SessionView[],...displayAvailability,launch:a?{activationVersion:a.activationVersion,activationDraftRevision:a.draftRevision,prefix:a.config.prefix,dailyCap:a.loyalty!.dailyCap}:null};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutatePointDropSession(env:Env,siteId:string,actor:ManagedLifecycleActor,action:DropSessionAction,now=Date.now()):Promise<Result>{
 if(!pointDropDraftCapability(env,siteId))return {code:"disabled"};
 if(!actor||!actor.userId||!actor.sessionHash||actor.userId.length>128||!validDropSessionAction(action))return {code:"invalid"};
 if(action.operation==="launch"&&!pointDropRuntimeReady(env,siteId))return {code:"disabled"};
 if(action.operation==="showOverlay"&&!displayFlag(env,siteId,"overlay")||action.operation==="showPublic"&&!displayFlag(env,siteId,"public"))return {code:"disabled"};
 try{if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
 const f=managedLifecycleRequestFence(env,siteId,actor,now);let changed:{session_id:string}|null;
 if(action.operation==="launch"){
  const a=await readManagedCommandActivation(env.DB,siteId,now);if(!validActive(env,siteId,a)||a.activationVersion!==action.expectedActivationVersion||a.draftRevision!==action.expectedActivationDraftRevision||a.config.prefix!==action.expectedPrefix)return {code:"not_ready"};
  const drafts=await readPointDropDrafts(env,siteId,actor,now);if(drafts.code!=="ok"||!("drafts" in drafts))return {code:"not_ready"};
  const d=drafts.drafts.find(x=>x.dropId===action.draftId);if(!d||d.state!=="draft"||!d.bindingCurrent||d.revision!==action.expectedDraftRevision||d.amount>a.loyalty!.dailyCap||collision(a,d.claimTrigger))return {code:"conflict"};
  const chatFence=env.TWITCH_MANAGED_BOT_POINT_DROP_CHAT_CONTROL_READY==="enabled"?" AND NOT EXISTS(SELECT 1 FROM community_point_drop_chat_controls c WHERE c.site_id=d.site_id AND c.state='armed' AND c.activation_version=? AND c.activation_draft_revision=? AND c.prefix=? AND (c.start_trigger=d.claim_trigger OR c.stop_trigger=d.claim_trigger))":"";
  const chatValues=chatFence?[a.activationVersion,a.draftRevision,a.config.prefix]:[];
  const at=d.scheduledAtMs??now;if(at<now-30000||at>now+604800000||at+d.durationSeconds*1000<=now)return {code:"invalid"};
  const af=managedModerationActivationCTEs(a,now);if(!af)return {code:"not_ready"};const r=a.registration;
  changed=await env.DB.prepare("WITH "+af.ctes+",actor_ok AS MATERIALIZED(SELECT 1 WHERE "+f.sql+") INSERT INTO community_point_drop_sessions(site_id,session_id,draft_id,draft_revision,revision,state,channel_connection_id,broadcaster_id,bot_user_id,attempt_id,registration_version,activation_version,activation_draft_revision,channel_generation,operator_generation,title,prefix,claim_trigger,amount,duration_seconds,max_claims,audience,daily_cap,starts_at_ms,ends_at_ms,launched_at_ms,launch_actor_id,launch_request_id) SELECT d.site_id,?,d.drop_id,d.revision,1,'open',d.channel_connection_id,d.broadcaster_id,?,?,?,?,?,?,?,d.title,?,d.claim_trigger,d.amount,d.duration_seconds,d.max_claims,d.audience,?,COALESCE(d.scheduled_at_ms,?),COALESCE(d.scheduled_at_ms,?)+d.duration_seconds*1000,?,?,? FROM community_point_drop_drafts d WHERE d.site_id=? AND d.drop_id=? AND d.revision=? AND d.state='draft' AND d.channel_connection_id=? AND d.broadcaster_id=? AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND EXISTS(SELECT 1 FROM actor_ok) AND NOT EXISTS(SELECT 1 FROM community_point_drop_sessions s WHERE s.site_id=d.site_id AND s.state='open' AND s.ends_at_ms>?)"+chatFence+" ON CONFLICT DO NOTHING RETURNING session_id").bind(...af.values,...f.values,action.sessionId,r.botUserId,r.attemptId,r.version,a.activationVersion,a.draftRevision,r.channelGeneration,r.operatorGeneration,a.config.prefix,a.loyalty!.dailyCap,now,now,now,actor.userId,action.requestId,siteId,d.dropId,d.revision,r.channelConnectionId,r.channelUserId,now,...chatValues).first<{session_id:string}>();
 }else if(action.operation==="showOverlay"||action.operation==="hideOverlay"||action.operation==="showPublic"||action.operation==="hidePublic"){
  const kind=action.operation==="showOverlay"||action.operation==="hideOverlay"?"overlay":"public",table=displayTable(kind);
  if(!await displaySchemaReady(env,kind))return {code:"schema_unavailable"};
  if(action.operation==="showOverlay"||action.operation==="showPublic"){
   const a=await readManagedCommandActivation(env.DB,siteId,now);if(!validActive(env,siteId,a)||!displayFlag(env,siteId,kind))return {code:"not_ready"};
   const raw=await env.DB.prepare(select+" WHERE s.site_id=? AND s.session_id=? AND s.revision=1 AND "+f.sql).bind(siteId,action.sessionId,...f.values).first<Raw>();
   if(!raw||!bindingMatches(raw,a)||raw.state!=="open"||raw.ends_at_ms<=now)return {code:"conflict"};
   const af=managedModerationActivationCTEs(a,now);if(!af)return {code:"not_ready"};
   changed=await env.DB.prepare("WITH "+af.ctes+",actor_ok AS MATERIALIZED(SELECT 1 WHERE "+f.sql+") INSERT INTO "+table+"(site_id,session_id,state,granted_at_ms,grant_actor_id,grant_request_id) SELECT s.site_id,s.session_id,'visible',?,?,? FROM community_point_drop_sessions s WHERE s.site_id=? AND s.session_id=? AND s.revision=1 AND s.state='open' AND s.ends_at_ms>? AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND EXISTS(SELECT 1 FROM actor_ok) ON CONFLICT DO NOTHING RETURNING session_id").bind(...af.values,...f.values,now,actor.userId,action.requestId,siteId,action.sessionId,now).first<{session_id:string}>();
  }else{
   changed=await env.DB.prepare("UPDATE "+table+" SET state='revoked',revoked_at_ms=?,revoke_actor_id=?,revoke_request_id=? WHERE site_id=? AND session_id=? AND state='visible' AND granted_at_ms<=? AND EXISTS(SELECT 1 FROM community_point_drop_sessions s WHERE s.site_id="+table+".site_id AND s.session_id="+table+".session_id AND s.revision=?) AND "+f.sql+" RETURNING session_id").bind(now,actor.userId,action.requestId,siteId,action.sessionId,now,action.expectedSessionRevision,...f.values).first<{session_id:string}>();
  }
 }else{
  changed=await env.DB.prepare("UPDATE community_point_drop_sessions SET state='stopped',revision=2,stopped_at_ms=?,stop_actor_id=?,stop_request_id=? WHERE site_id=? AND session_id=? AND revision=1 AND state='open' AND launched_at_ms<=? AND "+f.sql+" RETURNING session_id").bind(now,actor.userId,action.requestId,siteId,action.sessionId,now,...f.values).first<{session_id:string}>();
 }
 if(!changed||changed.session_id!==action.sessionId)return {code:"conflict"};
 if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};
 const active=pointDropRuntimeReady(env,siteId)?await readManagedCommandActivation(env.DB,siteId,now):null,a=validActive(env,siteId,active)?active:null,r=await env.DB.prepare(select+" WHERE s.site_id=? AND s.session_id=? AND "+f.sql).bind(siteId,action.sessionId,...f.values).first<Raw>();const session=r?project(r,a,now):null;if(session)for(const kind of ["overlay","public"] as const){if(!await displaySchemaReady(env,kind))continue;const g=await env.DB.prepare("SELECT state FROM "+displayTable(kind)+" WHERE site_id=? AND session_id=? AND "+f.sql).bind(siteId,action.sessionId,...f.values).first<{state:string}>();session[kind==="overlay"?"overlayState":"publicState"]=g?.state==="visible"?"visible":g?.state==="revoked"?"revoked":"hidden";}return session?{code:"ok",session}:{code:"storage_unavailable"};
 }catch{return {code:"storage_unavailable"};}
}
/** The only caller is verified managed chat ingress. A recognized current
 * claim command is consumed even if ineligible/duplicate; no normal chat
 * reward/keyword/welcome fallback and no provider send. */
export async function maybeClaimPointDrop(env:Env,a:ManagedCommandActivation,event:TwitchChatbotInboundEvent,deliveryId:string,now=Date.now()):Promise<{handled:boolean;awarded:boolean}>{
 const started=Date.now(),no={handled:false,awarded:false},denied={handled:true,awarded:false};
 const siteId=a.registration.siteId;if(!validActive(env,siteId,a)||!event?.verified||event.platform!=="twitch"||event.siteId!==siteId||event.channelId!==a.registration.channelUserId||(event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||typeof event.messageId!=="string"||!ID.test(event.messageId)||typeof deliveryId!=="string"||!ID.test(deliveryId)||typeof event.userId!=="string"||!USER.test(event.userId)||!Array.isArray(event.badges)||!int(event.occurredAtMs,0,now)||now-event.occurredAtMs>60000)return no;
 const parsed=parseChatbotCommand(event.text,a.config.prefix);if(!parsed||collision(a,parsed.trigger))return no;
 let s:Raw|null;try{s=await env.DB.prepare(select+" WHERE s.site_id=? AND s.state='open' AND s.prefix=? AND s.claim_trigger=? AND s.starts_at_ms<=? AND s.ends_at_ms>? ORDER BY s.launched_at_ms DESC LIMIT 1").bind(siteId,a.config.prefix,parsed.trigger,now,now).first<Raw>();}catch{return no;}
 if(!s)return no;
 if(!bindingMatches(s,a)||parsed.argsText!==""||event.userId===a.registration.botUserId||event.userId===a.registration.channelUserId||a.config.automationUserIds.includes(event.userId)||event.occurredAtMs<Math.max(s.starts_at_ms,s.launched_at_ms)||s.claimed>=s.max_claims)return denied;
 const subscribed=event.badges.includes("subscriber")||event.badges.includes("founder");if(s.audience==="subscriber"&&!subscribed)return denied;
 try{const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["point-drop-delivery-v1",siteId,deliveryId]))),deliveryHash=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
  const at=now+Math.max(0,Date.now()-started),f=managedModerationActivationCTEs(a,at);if(!f||!validActive(env,siteId,a)||at>=s.ends_at_ms||at-event.occurredAtMs>60000)return denied;
  const r=await env.DB.prepare("WITH "+f.ctes+" INSERT INTO community_point_drop_claims(site_id,session_id,user_id,message_id,delivery_hash,subscriber,amount,occurred_at_ms,received_at_ms) SELECT s.site_id,s.session_id,?,?,?,?,s.amount,?,? FROM community_point_drop_sessions s WHERE s.site_id=? AND s.session_id=? AND s.state='open' AND s.starts_at_ms<=? AND s.ends_at_ms>? AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND (SELECT count(*) FROM community_point_drop_claims c WHERE c.site_id=s.site_id AND c.session_id=s.session_id)<s.max_claims AND NOT EXISTS(SELECT 1 FROM community_point_drop_claims c WHERE c.site_id=s.site_id AND c.session_id=s.session_id AND c.user_id=?) AND NOT EXISTS(SELECT 1 FROM community_point_drop_claims c WHERE c.site_id=s.site_id AND (c.message_id=? OR c.delivery_hash=?)) AND COALESCE((SELECT sum(e.delta) FROM chatbot_loyalty_ledger e WHERE e.site_id=s.site_id AND e.platform='twitch' AND e.user_id=? AND e.kind='earn' AND e.earn_day=?),0)+s.amount<=s.daily_cap AND COALESCE((SELECT b.balance FROM chatbot_loyalty_balances b WHERE b.site_id=s.site_id AND b.platform='twitch' AND b.user_id=?),0)+s.amount<=? AND (SELECT count(*) FROM chatbot_loyalty_ledger e WHERE e.site_id=s.site_id AND e.platform='twitch' AND e.kind='earn' AND e.earn_day=?)<? ON CONFLICT DO NOTHING RETURNING session_id").bind(...f.values,event.userId,event.messageId,deliveryHash,subscribed?1:0,event.occurredAtMs,at,siteId,s.session_id,event.occurredAtMs,at,event.userId,event.messageId,deliveryHash,event.userId,Math.floor(at/86400000),event.userId,CHATBOT_POINTS_BALANCE_LIMIT,Math.floor(at/86400000),CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT).first<{session_id:string}>();
  return {handled:true,awarded:r?.session_id===s.session_id};
 }catch{return denied;}
}

/** Only invoked after authenticated OBS overlay token admission. Explicit
 * creator consent is tied to one immutable session. No public feed, IDs, title
 * or per-viewer details; current exact activation and grant checked anew. */
export type PointDropOverlayProjection={command:string;amount:number;maxClaims:number;claimed:number;audience:"viewer"|"subscriber";remainingMs:number};
async function readPointDropDisplay(env:Env,siteId:string,kind:DisplayKind,now=Date.now()):Promise<PointDropOverlayProjection|null>{
 if(!displayFlag(env,siteId,kind)||!managedTenantRuntimeAllowed(env,siteId)||!Number.isSafeInteger(now)||now<0)return null;
 try{if(!await displaySchemaReady(env,kind))return null;
 const table=displayTable(kind);
 // Cheap absence check before loading current activation; no public reads of
 // configuration or claimant data when this session has not opted in.
 const present=await env.DB.prepare("SELECT 1 AS allowed FROM community_point_drop_sessions s JOIN "+table+" g ON g.site_id=s.site_id AND g.session_id=s.session_id AND g.state='visible' AND g.granted_at_ms<=? WHERE s.site_id=? AND s.state='open' AND s.starts_at_ms<=? AND s.ends_at_ms>? LIMIT 1").bind(now,siteId,now,now).first<{allowed:number}>();if(present?.allowed!==1)return null;
 const a=await readManagedCommandActivation(env.DB,siteId,now);if(!validActive(env,siteId,a))return null;const f=managedModerationActivationCTEs(a,now);if(!f)return null;
 const raw=await env.DB.prepare("WITH "+f.ctes+" "+select+" JOIN "+table+" g ON g.site_id=s.site_id AND g.session_id=s.session_id AND g.state='visible' AND g.granted_at_ms<=? WHERE s.site_id=? AND s.state='open' AND s.starts_at_ms<=? AND s.ends_at_ms>? AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) LIMIT 2").bind(...f.values,now,siteId,now,now).all<Raw>();
 if(raw.results.length!==1||!bindingMatches(raw.results[0],a))return null;const p=project(raw.results[0],a,now);if(!p||p.state!=="open")return null;
 return {command:p.command,amount:p.amount,maxClaims:p.maxClaims,claimed:p.claimed,audience:p.audience,remainingMs:p.endsAtMs-now};
 }catch{return null;}
}
export const readPointDropOverlay=(env:Env,siteId:string,now=Date.now())=>readPointDropDisplay(env,siteId,"overlay",now);
export const readPointDropPublic=(env:Env,siteId:string,now=Date.now())=>readPointDropDisplay(env,siteId,"public",now);
