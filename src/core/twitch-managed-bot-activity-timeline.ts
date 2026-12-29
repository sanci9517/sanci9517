/** INT-011 P0.1: bounded stored receipts for the currently registered
 * channel. No provider calls, writes, credentials, viewer/message IDs or
 * arbitrary receipt text. Caller supplies the authorized site and rechecks
 * the exact browser session/host/admin membership before serialization. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedCommandBindingMatches,managedCommandRuntimeAvailability} from "./twitch-managed-bot-command-activation";
import {readCurrentManagedRegistration} from "./twitch-managed-bot-registration-store";
import {readManagedVerifiedEpochPair,sameManagedEpochPair} from "./twitch-managed-bot-registration-recovery";
import {MANAGED_MODERATION_RECEIPT_VERSION_SQL} from "./twitch-managed-bot-moderation-receipts";
import {managedStreamFlowFlag,managedStreamSchemaReady} from "./twitch-managed-bot-stream-rules";
const DAY=86400000,PER_SOURCE=65,MAX_EVENTS=20;
const SOURCE="stored_managed_activity_timeline" as const;
const SEND_STATES=["ignored","skipped","reserved","sending","sent","dropped","rejected","rate_limited","uncertain","cancelled"] as const;
const SKIP_REASONS=["schedule","stream_condition","activity_condition","cooldown","rate_or_budget","release_changed","configuration","other"] as const;
type SkipReason=typeof SKIP_REASONS[number];
type EventCode=typeof SEND_STATES[number]|"reserved_expired"|"sending_expired"|"moderation_pending"|"moderation_pending_stale"|"moderation_allow"|"moderation_dry_run"|"moderation_cancelled"|"moderation_delete_pending"|"moderation_delete_unknown"|"moderation_delete_confirmed"|"moderation_delete_blocked";
type TimelineEvent=Readonly<{kind:"command"|"timer"|"moderation"|"stream_online"|"stream_offline";code:EventCode;atMs:number;finalizedAtMs:number|null;activationVersion:number;draftRevision:number;reason:SkipReason|null}>;
type TimelineCode="ready"|"disabled"|"configuration_invalid"|"site_unavailable"|"grant_unavailable"|"storage_unavailable";
export type ManagedActivityTimeline=Readonly<{
 source:typeof SOURCE;liveProviderCheck:false;code:TimelineCode;
 windowMs:number;limit:number;limited:boolean|null;timersIncluded:boolean;streamsIncluded:boolean;
 events:readonly TimelineEvent[];
}>;
const integer=(n:unknown,min:number,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const empty=(code:TimelineCode,timersIncluded=false):ManagedActivityTimeline=>({source:SOURCE,liveProviderCheck:false,code,windowMs:DAY,limit:MAX_EVENTS,limited:null,timersIncluded,streamsIncluded:false,events:[]});
// Use the existing site/time indexes. Limit *before* filtering provenance
// and channel, so even a large old/private backlog cannot cause a large scan.
// Only the exact registered attempt and channel's commands/timers can leave
// these CTEs. The shared moderation ledger has no attempt ID: restrict to
// the exact matching release (including its single version before pause).
// There is intentionally no attempt to infer earlier moderation releases.
const window=(column:string)=>`site_id=(SELECT site FROM p) AND ${column} BETWEEN (SELECT since FROM p) AND (SELECT at FROM p)`;
const match="attempt_id=(SELECT attempt FROM p) AND channel_user_id=(SELECT channel FROM p)";
const TIMER_CTE=`,timer_recent AS MATERIALIZED(
 SELECT reserved_at_ms AS atMs,state,lease_until_ms AS leaseUntilMs,finalized_at_ms AS finalizedAtMs,
 command_activation_version AS activationVersion,draft_revision AS draftRevision,(${match}) AS matches,
 CASE WHEN state<>'skipped' THEN NULL
 WHEN reason IN ('before-start','ended','not-due','already-processed','stale-occurrence','quiet-hours') THEN 'schedule'
 WHEN reason IN ('live-required','offline-required','game-offline-conflict','game-unavailable','game-mismatch') THEN 'stream_condition'
 WHEN reason IN ('activity-unavailable','insufficient-messages','insufficient-contributors') THEN 'activity_condition'
 WHEN reason IN ('cooldown','shared-timer-spacing') THEN 'cooldown'
 WHEN reason IN ('rate-limited','budget-unavailable','budget-exhausted') THEN 'rate_or_budget'
 WHEN reason IN ('disabled','paused','revision-mismatch','channel-mismatch') THEN 'release_changed'
 WHEN reason IN ('invalid-context','invalid-rotation','unsupported-message') THEN 'configuration'
 ELSE 'other' END AS reason
 FROM twitch_managed_chatbot_timer_receipts INDEXED BY twitch_managed_timer_receipts_budget
 WHERE ${window("reserved_at_ms")} ORDER BY reserved_at_ms DESC LIMIT ${PER_SOURCE}
)`;
const STREAM_CTE=`,stream_recent AS MATERIALIZED(
 SELECT CASE event_type WHEN 'stream.online' THEN 'stream_online' WHEN 'stream.offline' THEN 'stream_offline' ELSE 'invalid' END AS kind,
 reserved_at_ms AS atMs,state,lease_until_ms AS leaseUntilMs,finalized_at_ms AS finalizedAtMs,
 activation_version AS activationVersion,draft_revision AS draftRevision,(${match}) AS matches
 FROM twitch_managed_stream_receipts INDEXED BY twitch_managed_stream_site_expiry
 WHERE site_id=(SELECT site FROM p) AND expires_at_ms BETWEEN (SELECT since+172800000 FROM p) AND (SELECT at+172800000 FROM p)
 ORDER BY expires_at_ms DESC LIMIT ${PER_SOURCE}
)`;
const readSql=(timers:boolean,streams:boolean)=>`WITH p(site,attempt,channel,since,at) AS (VALUES(?,?,?,?,?)),
 command_recent AS MATERIALIZED(
 SELECT reserved_at_ms AS atMs,state,lease_until_ms AS leaseUntilMs,finalized_at_ms AS finalizedAtMs,
 activation_version AS activationVersion,draft_revision AS draftRevision,(${match}) AS matches
 FROM twitch_managed_chatbot_command_receipts INDEXED BY twitch_managed_command_receipts_budget
 WHERE ${window("reserved_at_ms")} ORDER BY reserved_at_ms DESC LIMIT ${PER_SOURCE}
 ),release AS MATERIALIZED(
 SELECT activation_version-paused AS activationVersion,draft_revision AS draftRevision,activated_at_ms AS activatedAtMs
 FROM twitch_managed_chatbot_command_activations WHERE site_id=(SELECT site FROM p) AND ${match}
 AND paused IN (0,1) AND updated_at_ms<=(SELECT at FROM p)
 ),moderation_recent AS MATERIALIZED(
 SELECT received_at AS atMs,${MANAGED_MODERATION_RECEIPT_VERSION_SQL} AS activationVersion,revision AS draftRevision,
 CASE WHEN status='pending' AND rule_id IS NULL AND proposed_action IS NULL AND match_count=0 THEN 'moderation_pending'
 WHEN status='allow' AND rule_id IS NULL AND proposed_action IS NULL AND match_count=0 THEN 'moderation_allow'
 WHEN status='cancelled' AND rule_id IS NULL AND proposed_action IS NULL AND match_count=0 THEN 'moderation_cancelled'
 WHEN status='dry_run' AND rule_id IS NOT NULL AND proposed_action IN ('warn','delete','timeout','ban') AND match_count BETWEEN 1 AND 32 THEN 'moderation_dry_run'
 WHEN proposed_action='delete' AND rule_id IS NOT NULL AND match_count BETWEEN 1 AND 8 AND status IN ('managed_delete_reserved','managed_delete_dispatching') THEN 'moderation_delete_pending'
 WHEN proposed_action='delete' AND rule_id IS NOT NULL AND match_count BETWEEN 1 AND 8 AND status='managed_delete_executed' THEN 'moderation_delete_confirmed'
 WHEN proposed_action='delete' AND rule_id IS NOT NULL AND match_count BETWEEN 1 AND 8 AND status='managed_delete_provider_uncertain' THEN 'moderation_delete_unknown'
 WHEN proposed_action='delete' AND rule_id IS NOT NULL AND match_count BETWEEN 1 AND 8 AND status IN ('managed_delete_dispatch_cancelled','managed_delete_dispatch_grant_unverified','managed_delete_role_missing','managed_delete_shared_chat_blocked','managed_delete_provider_rejected','managed_delete_provider_auth_failed','managed_delete_provider_rate_limited') THEN 'moderation_delete_blocked'
 ELSE 'invalid' END AS state
 FROM chatbot_moderation_events INDEXED BY chatbot_mod_budget
 WHERE ${window("received_at")} ORDER BY received_at DESC LIMIT ${PER_SOURCE}
 )${timers?TIMER_CTE:""}${streams?STREAM_CTE:""}
 SELECT 'meta' AS kind,NULL AS atMs,NULL AS state,NULL AS leaseUntilMs,NULL AS finalizedAtMs,NULL AS activationVersion,NULL AS draftRevision,NULL AS reason,
 CASE WHEN (SELECT count(*) FROM command_recent)>=${PER_SOURCE} OR (SELECT count(*) FROM moderation_recent)>=${PER_SOURCE}${timers?` OR (SELECT count(*) FROM timer_recent)>=${PER_SOURCE}`:""} ${streams?` OR (SELECT count(*) FROM stream_recent)>=${PER_SOURCE}`:""} THEN 1 ELSE 0 END AS limitHit
 WHERE EXISTS(SELECT 1 FROM sites WHERE id=(SELECT site FROM p) AND status='active')
 UNION ALL SELECT 'command',atMs,state,leaseUntilMs,finalizedAtMs,activationVersion,draftRevision,NULL,0 FROM command_recent WHERE matches=1
 UNION ALL SELECT 'moderation',m.atMs,m.state,NULL,NULL,m.activationVersion,m.draftRevision,NULL,0 FROM moderation_recent m JOIN release r
 ON r.activationVersion=m.activationVersion AND r.draftRevision=m.draftRevision AND m.atMs>=r.activatedAtMs
 ${timers?"UNION ALL SELECT 'timer',atMs,state,leaseUntilMs,finalizedAtMs,activationVersion,draftRevision,reason,0 FROM timer_recent WHERE matches=1":""}
 ${streams?"UNION ALL SELECT s.kind,s.atMs,s.state,s.leaseUntilMs,s.finalizedAtMs,s.activationVersion,s.draftRevision,NULL,0 FROM stream_recent s JOIN release r ON r.activationVersion=s.activationVersion AND r.draftRevision=s.draftRevision AND s.atMs>=r.activatedAtMs WHERE s.matches=1":""}`;
type Row={kind:string;atMs:number|null;state:string|null;leaseUntilMs:number|null;finalizedAtMs:number|null;activationVersion:number|null;draftRevision:number|null;reason:string|null;limitHit:number};
function project(row:Row,since:number,now:number):TimelineEvent|null{
 if(row.limitHit!==0||!integer(row.atMs,since,now)||!integer(row.activationVersion,1)||!integer(row.draftRevision,1))return null;
 const kind=row.kind;
 if(kind!=="command"&&kind!=="timer"&&kind!=="moderation"&&kind!=="stream_online"&&kind!=="stream_offline")return null;
 let code:EventCode,reason:SkipReason|null=null;
 if(kind==="moderation"){
  if(row.leaseUntilMs!==null||row.finalizedAtMs!==null||row.reason!==null)return null;
  switch(row.state){
   case "moderation_pending":code=row.atMs<=now-60000?"moderation_pending_stale":"moderation_pending";break;
   case "moderation_delete_pending":code=row.atMs<=now-30000?"moderation_delete_unknown":"moderation_delete_pending";break;
   case "moderation_allow":case "moderation_cancelled":case "moderation_dry_run":case "moderation_delete_confirmed":case "moderation_delete_unknown":case "moderation_delete_blocked":code=row.state;break;
   default:return null;
  }
 }else{
  if(!SEND_STATES.includes(row.state as typeof SEND_STATES[number])||kind!=="timer"&&row.state==="skipped"||kind==="timer"&&row.state==="ignored")return null;
  code=row.state as typeof SEND_STATES[number];
  if(!integer(row.leaseUntilMs,row.atMs+1)||row.leaseUntilMs!==row.atMs+(kind==="timer"?20000:30000))return null;
  if(code==="reserved"||code==="sending"){
   if(row.finalizedAtMs!==null)return null;
   if(row.leaseUntilMs<=now)code=code==="reserved"?"reserved_expired":"sending_expired";
  }else if(!integer(row.finalizedAtMs,row.atMs,now))return null;
  if(code==="skipped"){
   if(!SKIP_REASONS.includes(row.reason as SkipReason))return null;
   reason=row.reason as SkipReason;
  }else if(row.reason!==null)return null;
 }
 return {kind,code,atMs:row.atMs,finalizedAtMs:row.finalizedAtMs,activationVersion:row.activationVersion,draftRevision:row.draftRevision,reason};
}
async function siteActive(env:Env,siteId:string):Promise<boolean>{
 return !!await env.DB.prepare("SELECT 1 AS active FROM sites WHERE id=? AND status='active'").bind(siteId).first();
}
export async function readManagedActivityTimeline(env:Env,siteId:string,now=Date.now(),fenceAt=now):Promise<ManagedActivityTimeline>{
 if(!managedTenantRuntimeAllowed(env,siteId))return empty("disabled");
 const gate=managedCommandRuntimeAvailability(env);
 if(gate!=="ready")return empty(gate);
 if(!integer(now,0,Number.MAX_SAFE_INTEGER-2*DAY)||!integer(fenceAt,now,Number.MAX_SAFE_INTEGER-2*DAY))return empty("storage_unavailable");
 const timers=env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY==="enabled",started=Date.now();
 try{
  if(!await siteActive(env,siteId))return empty("site_unavailable");
  const current=await readCurrentManagedRegistration(env.DB,siteId);
  if(!current.ok)return empty("storage_unavailable");
  const r=current.record;
  if(!r||r.siteId!==siteId||!managedCommandBindingMatches(env,r))return empty("grant_unavailable");
  const pair=await readManagedVerifiedEpochPair(env.DB,r,fenceAt);
  if(!pair)return empty("grant_unavailable");
  const streams=managedStreamFlowFlag(env)&&await managedStreamSchemaReady(env.DB);
  const since=Math.max(0,now-DAY);
  const rows=(await env.DB.prepare(readSql(timers,streams)).bind(siteId,r.attemptId,r.channelUserId,since,now).all<Row>()).results;
  if(!Array.isArray(rows)||rows.length>(2+Number(timers)+Number(streams))*PER_SOURCE+1)return empty("storage_unavailable");
  const meta=rows.filter(row=>row.kind==="meta");
  if(meta.length!==1||!([0,1].includes(meta[0].limitHit)))return empty("storage_unavailable");
  const events:TimelineEvent[]=[];
  for(const row of rows){
   if(row.kind==="meta")continue;
   const event=project(row,since,now);if(!event)return empty("storage_unavailable");events.push(event);
  }
  // The snapshot is discarded if a grant was revoked, renewed, replaced,
  // or lost validity during the read; never turn a stale pair into a live
  // availability claim. No new authorization is needed for subsequent work.
  const finalNow=fenceAt+Math.max(0,Date.now()-started);
  if(!await siteActive(env,siteId)||!sameManagedEpochPair(pair,await readManagedVerifiedEpochPair(env.DB,r,finalNow)))return empty("grant_unavailable");
  const streamEvents=events.filter(e=>e.kind==="stream_online"||e.kind==="stream_offline");
  if(streamEvents.length){
   const release=await env.DB.prepare("SELECT activation_version-paused AS activationVersion,draft_revision AS draftRevision,activated_at_ms AS activatedAtMs FROM twitch_managed_chatbot_command_activations WHERE site_id=? AND attempt_id=? AND channel_user_id=? AND paused IN (0,1)").bind(siteId,r.attemptId,r.channelUserId).first<{activationVersion:number;draftRevision:number;activatedAtMs:number}>();
   if(!release||!managedStreamFlowFlag(env)||streamEvents.some(e=>e.activationVersion!==release.activationVersion||e.draftRevision!==release.draftRevision||e.atMs<release.activatedAtMs))return empty("grant_unavailable");
   if(!sameManagedEpochPair(pair,await readManagedVerifiedEpochPair(env.DB,r, fenceAt+Math.max(0,Date.now()-started))))return empty("grant_unavailable");
  }
  events.sort((a,b)=>b.atMs-a.atMs||a.kind.localeCompare(b.kind)||b.activationVersion-a.activationVersion||b.draftRevision-a.draftRevision||a.code.localeCompare(b.code)||(b.finalizedAtMs??0)-(a.finalizedAtMs??0)||(a.reason??"").localeCompare(b.reason??""));
  return {source:SOURCE,liveProviderCheck:false,code:"ready",windowMs:DAY,limit:MAX_EVENTS,limited:meta[0].limitHit===1||events.length>MAX_EVENTS,timersIncluded:timers,streamsIncluded:streams,events:events.slice(0,MAX_EVENTS)};
 }catch{return empty("storage_unavailable");}
}
