/** Read-only, bounded stored-sample diagnostics for managed dry-run moderation.
 * Nothing here is an enforcement gate or evidence of complete Twitch chat.
 * Provenance tags distinguish new managed receipts from the legacy/private
 * ledger; rule-level counts refer to the selected (strongest) proposal only. */
import type {Env} from '../types/env';
import {managedTenantRuntimeAllowed} from './twitch-managed-bot-tenant-policy';
import {managedCommandRuntimeAvailability} from './twitch-managed-bot-command-activation';
import {decodeManagedCommandConfig} from './twitch-managed-bot-keyword-replies';
import {CHATBOT_MODERATION_ACTIONS,type ChatbotModerationActionKind,type ChatbotModerationRuleKind} from './chatbot-moderation';
import {TWITCH_BOT_MODERATION_SCOPES} from './twitch-chatbot-oauth';
import {createManagedBotOperatorGrantStore} from './twitch-managed-bot-operator-store';
import {inspectManagedBotGrantProfile} from './twitch-managed-bot-renewal';
import type {ManagedBotGrantProfile} from './twitch-managed-bot-credentials';
import {managedModerationDeleteAllowed} from './twitch-managed-bot-moderation-delete-policy';
import {managedLifecycleRequestFence} from './twitch-managed-bot-admin-authorization';
import {MANAGED_MODERATION_RECEIPT_VERSION_SQL,MANAGED_MODERATION_SAMPLE_DAY,MANAGED_MODERATION_SAMPLE_MINUTE} from './twitch-managed-bot-moderation-receipts';
const DAY=86_400_000,MINUTE=60_000,MAX_ROWS=4001,MAX_RELEASES=20;
const STATES=['allow','dryRun','cancelled','pendingRecent','pendingStale'] as const;
type State=typeof STATES[number];
const source='stored_managed_moderation_sample' as const;
// This is an encrypted stored profile inspection, never live role/consent
// proof. A separate immutable enforcement path is intentionally unavailable.
const enforcementFor=(profile:ManagedBotGrantProfile|null,ready:boolean,deleteReview=false)=>Object.freeze({available:false as const,code:deleteReview?'managed_delete_review_gate' as const:'managed_dry_run_only' as const,
 operatorGrantProfile:profile,operatorGrantReady:ready,missingOperatorScopes:profile===null?null:profile==='chat'?Object.freeze([...TWITCH_BOT_MODERATION_SCOPES]):Object.freeze([] as string[]),
 automaticBanAvailable:false as const});
const enforcement=enforcementFor(null,false);
const safeInt=(n:unknown,min=0,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const blank=()=>({total:0,allow:0,dryRun:0,cancelled:0,pendingRecent:0,pendingStale:0,proposals:{warn:0,delete:0,timeout:0,ban:0}});
type Counts=ReturnType<typeof blank>;
const windows=()=>({last24h:blank(),last48h:blank()});
type Windows=ReturnType<typeof windows>;
type Rule={id:string;kind:ChatbotModerationRuleKind;selectedLast24h:number;selectedLast48h:number};
type Release={activationVersion:number;draftRevision:number;windows:Windows};
type Snapshot={activationVersion:number;draftRevision:number;paused:boolean;policyMode:'dry-run'|'enforce-delete-review'|'none';rules:Rule[]};
type Quota={used:number;limit:number;remaining:number|null};
const DELETE_STATES=['reserved','dispatching','dispatch_cancelled','dispatch_grant_unverified','role_missing','shared_chat_blocked','executed','provider_rejected','provider_auth_failed','provider_rate_limited','provider_uncertain'] as const;
type DeleteState=typeof DELETE_STATES[number];
const blankDelete=()=>Object.fromEntries(DELETE_STATES.map(x=>[x,0])) as Record<DeleteState,number>;
type DeleteReview={stage:boolean;releaseCurrentActor:boolean;windows:{last24h:ReturnType<typeof blankDelete>;last48h:ReturnType<typeof blankDelete>}};

export type ManagedModerationDiagnostics=Readonly<{
 source:typeof source;code:'ready'|'disabled'|'invalid'|'storage_unavailable';runtimeGate:ReturnType<typeof managedCommandRuntimeAvailability>;
 enforcement:typeof enforcement;complete:boolean;sampledRows:number;futureRows:number;unclassifiedRows:number;
 storedActivation:Snapshot|null;windows:Windows|null;releases:readonly Release[];omittedReleases:number;
 sharedSamplingQuota:{lastMinute:Quota;last24h:Quota}|null;deleteReview?:DeleteReview;
}>;
const failure=(code:ManagedModerationDiagnostics['code'],runtimeGate:ManagedModerationDiagnostics['runtimeGate']):ManagedModerationDiagnostics=>({source,code,runtimeGate,enforcement,complete:false,sampledRows:0,futureRows:0,unclassifiedRows:0,storedActivation:null,windows:null,releases:[],omittedReleases:0,sharedSamplingQuota:null});
type ActivationRow={activationVersion:number;draftRevision:number;paused:number;json:string;channel:string;bot:string};
type Row={activationVersion:number|null;revision:number|null;bucket:string;ruleId:string|null;action:string|null;last48h:number;last24h:number;lastMinute:number};
// Limit the *entire* site's shared ledger before grouping; filtering managed
// rows first would not bound a large legacy/private backlog. The 0044 budget
// index covers the bounded site/time read. Only a current rule's author-
// configured ID may cross this SQL boundary; no receipt or viewer identity.
const ROLLUP=`WITH recent AS MATERIALIZED(
 SELECT ${MANAGED_MODERATION_RECEIPT_VERSION_SQL} AS activationVersion,revision,status,rule_id,proposed_action,match_count,received_at
 FROM chatbot_moderation_events INDEXED BY chatbot_mod_budget WHERE site_id=? AND received_at>=? AND EXISTS(SELECT 1 FROM sites WHERE sites.id=chatbot_moderation_events.site_id AND status='active')
 ORDER BY received_at DESC LIMIT ${MAX_ROWS}
), bucketed AS(
 SELECT CASE WHEN received_at>? THEN NULL ELSE activationVersion END AS activationVersion,
 CASE WHEN received_at<=? AND activationVersion IS NOT NULL THEN revision END AS revision,
 CASE WHEN received_at>? THEN 'future' WHEN activationVersion IS NULL THEN 'unclassified'
  WHEN status='pending' AND rule_id IS NULL AND proposed_action IS NULL AND match_count=0 THEN CASE WHEN received_at<? THEN 'pendingStale' ELSE 'pendingRecent' END
  WHEN status IN ('allow','cancelled') AND rule_id IS NULL AND proposed_action IS NULL AND match_count=0 THEN status
  WHEN status='dry_run' AND rule_id IS NOT NULL AND proposed_action IN ('warn','delete','timeout','ban') AND match_count BETWEEN 1 AND 32 THEN 'dryRun'
  WHEN status IN (${DELETE_STATES.map(x=>"'managed_delete_"+x+"'").join(',')}) AND rule_id IS NOT NULL AND proposed_action='delete' AND match_count BETWEEN 1 AND 8 THEN status
  ELSE 'invalid' END AS bucket,
 CASE WHEN received_at<=? AND activationVersion=? AND revision=? AND status='dry_run' THEN rule_id END AS ruleId,
 CASE WHEN received_at<=? AND activationVersion IS NOT NULL AND status='dry_run' THEN proposed_action END AS action,
 received_at FROM recent
)
SELECT activationVersion,revision,bucket,ruleId,action,count(*) AS last48h,coalesce(sum(received_at>=?),0) AS last24h,
 coalesce(sum(received_at>=?),0) AS lastMinute FROM bucketed GROUP BY activationVersion,revision,bucket,ruleId,action`;
function add(w:Windows,state:State,r:Row,action:ChatbotModerationActionKind|null){
 for(const [counts,n] of [[w.last24h,r.last24h],[w.last48h,r.last48h]] as const){
  counts.total+=n;counts[state]+=n;if(action!==null)counts.proposals[action]+=n;
 }
}
const quota=(used:number,limit:number,complete:boolean):Quota=>({used,limit,remaining:complete?Math.max(0,limit-used):null});
export async function readManagedModerationDiagnostics(env:Env,siteId:string,now=Date.now()):Promise<ManagedModerationDiagnostics>{
 const runtimeGate=managedCommandRuntimeAvailability(env),started=Date.now();
 if(!managedTenantRuntimeAllowed(env,siteId)||!safeInt(now,0,Number.MAX_SAFE_INTEGER-2*DAY))return failure('invalid',runtimeGate);
 if(env.TWITCH_MANAGED_BOT_SCHEMA_READY!=='enabled')return failure('disabled',runtimeGate);
 try{
  if(!await env.DB.prepare("SELECT id FROM sites WHERE id=? AND status='active'").bind(siteId).first<{id:string}>())return failure('invalid',runtimeGate);
  let operatorProfile:ManagedBotGrantProfile|null=null,operatorReady=false;
  if(env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE==='d1'){
   try{const p=await inspectManagedBotGrantProfile(env,await createManagedBotOperatorGrantStore(env.DB).read(),now);operatorProfile=p.profile;operatorReady=p.ready&&p.profile==='moderation';}catch{/* Unknown profile, no claims. */}
  }else if(env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE==='env'||env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE===undefined){
   // Environment credentials are always verified using chat-only contract.
   operatorProfile='chat';
  }
  const activationSQL=`SELECT activation_version AS activationVersion,draft_revision AS draftRevision,paused,
   compiled_commands_json AS json,channel_user_id AS channel,bot_user_id AS bot
   FROM twitch_managed_chatbot_command_activations WHERE site_id=? AND EXISTS(SELECT 1 FROM sites WHERE sites.id=twitch_managed_chatbot_command_activations.site_id AND status='active')`;
  const row=await env.DB.prepare(activationSQL).bind(siteId).first<ActivationRow>();
  let storedActivation:Snapshot|null=null,releaseCurrentActor=false;const deleteStage=managedModerationDeleteAllowed(env,siteId);
  if(row){
   if(!safeInt(row.activationVersion,1)||!safeInt(row.draftRevision,1)||(row.paused!==0&&row.paused!==1)||typeof row.json!=='string'||row.json.length>65536)return failure('storage_unavailable',runtimeGate);
   const decoded=decodeManagedCommandConfig(JSON.parse(row.json));
   if(!decoded||decoded.config.siteId!==siteId||decoded.config.revision!==row.draftRevision||decoded.config.channelId!==row.channel||decoded.config.botUserId!==row.bot||!decoded.config.enabled)return failure('storage_unavailable',runtimeGate);
   storedActivation={activationVersion:row.activationVersion,draftRevision:row.draftRevision,paused:row.paused===1,policyMode:decoded.moderation?.mode==='enforce'?'enforce-delete-review':decoded.moderation?'dry-run':'none',
    rules:(decoded.moderation?.rules??[]).filter(r=>r.enabled).map(r=>({id:r.id,kind:r.kind,selectedLast24h:0,selectedLast48h:0}))};
   // Initial decoding supplies the immutable actor only; authorization is
   // sampled at the final read after the bounded aggregation below.
  }
  const rows=(await env.DB.prepare(ROLLUP).bind(siteId,now-2*DAY,now,now,now,now-MINUTE,now,
   storedActivation?.activationVersion??0,storedActivation?.draftRevision??0,now,now-DAY,now-MINUTE).all<Row>()).results;
  if(!Array.isArray(rows)||rows.length>MAX_ROWS)return failure('storage_unavailable',runtimeGate);
  const rollup=windows(),releases=new Map<string,Release>(),rules=new Map(storedActivation?.rules.map(r=>[r.id,r])??[]);
  let sampledRows=0,futureRows=0,unclassifiedRows=0,usedMinute=0,usedDay=0,deleteRows=0;
  const deleteWindows={last24h:blankDelete(),last48h:blankDelete()};
  for(const r of rows){
   if(!safeInt(r.last48h,1,MAX_ROWS)||!safeInt(r.last24h,0,r.last48h)||!safeInt(r.lastMinute,0,r.last24h))return failure('storage_unavailable',runtimeGate);
   sampledRows+=r.last48h;usedDay+=r.last24h;usedMinute+=r.lastMinute;
   if(r.bucket==='future'||r.bucket==='unclassified'){
    if(r.activationVersion!==null||r.revision!==null||r.ruleId!==null||r.action!==null)return failure('storage_unavailable',runtimeGate);
    if(r.bucket==='future')futureRows+=r.last48h;else unclassifiedRows+=r.last48h;
    continue;
   }
   if(!safeInt(r.activationVersion,1)||!safeInt(r.revision,1))return failure('storage_unavailable',runtimeGate);
   if(r.bucket.startsWith('managed_delete_')){
    const state=r.bucket.slice('managed_delete_'.length) as DeleteState;
    if(!DELETE_STATES.includes(state)||r.ruleId!==null||r.action!==null)return failure('storage_unavailable',runtimeGate);
    deleteWindows.last24h[state]+=r.last24h;deleteWindows.last48h[state]+=r.last48h;deleteRows+=r.last48h;
    continue;
   }
   if(!STATES.includes(r.bucket as State))return failure('storage_unavailable',runtimeGate);
   const state=r.bucket as State,action=state==='dryRun'?r.action as ChatbotModerationActionKind:null;
   if(state==='dryRun'?action===null||!CHATBOT_MODERATION_ACTIONS.includes(action):r.action!==null)return failure('storage_unavailable',runtimeGate);
   const current=storedActivation?.activationVersion===r.activationVersion&&storedActivation.draftRevision===r.revision;
   if(state==='dryRun'&&current){
    const rule=typeof r.ruleId==='string'?rules.get(r.ruleId):undefined;
    if(!rule)return failure('storage_unavailable',runtimeGate);
    rule.selectedLast24h+=r.last24h;rule.selectedLast48h+=r.last48h;
   }else if(r.ruleId!==null)return failure('storage_unavailable',runtimeGate);
   const key=`${r.activationVersion}:${r.revision}`;
   let release=releases.get(key);if(!release){release={activationVersion:r.activationVersion,draftRevision:r.revision,windows:windows()};releases.set(key,release);}
   add(release.windows,state,r,action);add(rollup,state,r,action);
  }
  if(sampledRows>MAX_ROWS||sampledRows!==rollup.last48h.total+futureRows+unclassifiedRows+deleteRows)return failure('storage_unavailable',runtimeGate);
  const complete=sampledRows<MAX_ROWS&&futureRows===0;
  // Do not combine counts from an old release with a new release/actor
  // snapshot. Recheck the exact stored tuple and evaluate the actor in the
  // same final SELECT to prevent a release/role race from claiming readiness.
  const finalNow=now+Math.max(0,Date.now()-started);
  if(managedModerationDeleteAllowed(env,siteId)!==deleteStage)return failure('storage_unavailable',runtimeGate);
  const actor=row&&deleteStage&&row.paused===0?decodeManagedCommandConfig(JSON.parse(row.json))?.moderationDeleteActor:null;
  if(actor){
   const gate=managedLifecycleRequestFence(env,siteId,actor,finalNow);
   const proof=await env.DB.prepare(`SELECT CASE WHEN (${gate.sql}) THEN 1 ELSE 0 END AS actorCurrent FROM (${activationSQL}) a
    WHERE a.activationVersion=? AND a.draftRevision=? AND a.paused=? AND a.json=? AND a.channel=? AND a.bot=?`)
    .bind(...gate.values,siteId,row!.activationVersion,row!.draftRevision,row!.paused,row!.json,row!.channel,row!.bot).first<{actorCurrent:number}>();
   if(!proof||(proof.actorCurrent!==0&&proof.actorCurrent!==1))return failure('storage_unavailable',runtimeGate);
   releaseCurrentActor=proof.actorCurrent===1;
  }else{
   const fresh=await env.DB.prepare(activationSQL).bind(siteId).first<ActivationRow>();
   if(!!fresh!==!!row||fresh&&row&&(fresh.activationVersion!==row.activationVersion||fresh.draftRevision!==row.draftRevision||fresh.paused!==row.paused||fresh.json!==row.json||fresh.channel!==row.channel||fresh.bot!==row.bot))return failure('storage_unavailable',runtimeGate);
  }
  const ordered=[...releases.values()].sort((a,b)=>b.activationVersion-a.activationVersion||b.draftRevision-a.draftRevision);
  return {source,code:'ready',runtimeGate,enforcement:enforcementFor(operatorProfile,operatorReady,deleteStage||storedActivation?.policyMode==='enforce-delete-review'),complete,sampledRows,futureRows,unclassifiedRows,storedActivation,windows:rollup,
   releases:ordered.slice(0,MAX_RELEASES),omittedReleases:Math.max(0,ordered.length-MAX_RELEASES),sharedSamplingQuota:{lastMinute:quota(usedMinute,MANAGED_MODERATION_SAMPLE_MINUTE,complete),last24h:quota(usedDay,MANAGED_MODERATION_SAMPLE_DAY,complete)},...(deleteStage||deleteRows>0||storedActivation?.policyMode==='enforce-delete-review'?{deleteReview:{stage:deleteStage,releaseCurrentActor,windows:deleteWindows}}:{})};
 }catch{return failure('storage_unavailable',runtimeGate);}
}
