/** Review-only 0059 managed timer snapshots and one-shot durable reservations.
 * No private config mutation or provider chat writes; all entry points are
 * site-authorized server-internal operations. */
import type {Env} from "../types/env";
import {isSiteId} from "./site-context";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import type {ChatbotConfig} from "./chatbot-commands";
import {compileDraft} from "./chatbot-workspace";
import {CHATBOT_MANAGED_TIMER_SPACING_MS,normalizeChatbotTimer,latestChatbotTimerOccurrence,nextChatbotTimerOccurrence,decideChatbotTimerRun,type ChatbotTimer,type ChatbotTimerRotationState} from "./chatbot-timers";
import {managedCommandRuntimeAvailability,readManagedCommandActivation,managedCommandActivationFence,type ManagedCommandActivation,type ManagedCommandEnv} from "./twitch-managed-bot-command-activation";
import {reconcileManagedBotRegistration} from "./twitch-managed-bot-registration-service";
import {managedTimerSupported,managedTimerFeatureReady,managedTimerActivityReady,MANAGED_TIMER_ACTIVITY_DAILY_CAP,managedTimerProvisionalPolicy,managedTimerLocalPolicy,managedTimerStreamFinalFence,renderManagedTimerText,resolveManagedTimerRotationItem} from "./twitch-managed-bot-timer-capability";
import {managedTimerTenantContextFinalFence,type ManagedTimerTenantContext} from "./chatbot-tenant-context";
import {isFreshChatbotStreamContext,type ChatbotStreamContext} from "./chatbot-stream-context";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {compareManagedTimerRelease,type ManagedTimerComparison} from "./twitch-managed-bot-timer-comparison";
import {MANAGED_TIMER_ACTIVITY_RETENTION_MS,MANAGED_TIMER_ACTIVITY_MAX_ROWS,managedActivityHashes,managedActivityScope,managedActivityStats} from "./twitch-managed-bot-timer-activity";

const MINUTE=60000,DAY=86400000,RETENTION=2*DAY,LEASE=20000,MAX_TIMERS=30,SHARED_TIMER_GAP_MS=CHATBOT_MANAGED_TIMER_SPACING_MS;
// A reservation starts the minimum spacing, but a delayed/unknown POST may
// occur near the end of its lease. A finalized attempt fences from completion
// (capped by the enforced send lease); an unresolved sending receipt fences
// from lease expiry. The fence spaces local POST attempts, not externally
// observed Twitch delivery timestamps. The 70s reservation index window
// bounds reads even if old receipts have not yet been purged. Skips never
// extend spacing; a crashed Worker cannot create a lasting block.
const timerSpacingEnd="MAX(r.reserved_at_ms,COALESCE(MIN(r.finalized_at_ms,r.lease_until_ms),0),CASE WHEN r.state='sending' THEN r.lease_until_ms ELSE 0 END)";
type DB=Env["DB"];
type TimerEnv=ManagedCommandEnv;
const clock=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-RETENTION;
const version=(value:unknown,min=1):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=min&&value<Number.MAX_SAFE_INTEGER;
const site=isSiteId;
const gate=(env:TimerEnv)=>managedTimerFeatureReady(env)?managedCommandRuntimeAvailability(env):"disabled";
function freeze<T>(value:T):T{if(value&&typeof value==="object"){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;}
type DraftRow={draftRevision:number;draftJson:string};
type TimerRow={siteId:string;commandActivationVersion:number;timerActivationVersion:number;draftRevision:number;attemptId:string;channelUserId:string;timersJson:string;paused:number;activatedAtMs:number;updatedAtMs:number};
type StateRow={timerId:string;lastProcessedAt:number;lastSuccessAt:number|null;rotationJson:string|null;lastResult?:string|null;lastReason?:string|null;lastServiceAt?:number|null};
const COLS="site_id AS siteId,command_activation_version AS commandActivationVersion,timer_activation_version AS timerActivationVersion,draft_revision AS draftRevision,attempt_id AS attemptId,channel_user_id AS channelUserId,timers_json AS timersJson,paused,activated_at_ms AS activatedAtMs,updated_at_ms AS updatedAtMs";
// The HTTP membership gate supplies the initiating session hash, never a
// caller-selected actor or another session for the same user. A logout,
// expiry, role change or site/member revocation racing provider reconciliation
// must prevent the resulting CAS, including on the first site.
export type ManagedTimerActor=ManagedLifecycleActor;
function adminFence(env:TimerEnv,siteId:string,actor:ManagedTimerActor|undefined,now:number){
 // Internal fixture/compatibility callers without an HTTP actor are
 // accepted only when membership enforcement is off; the route always
 // supplies an actor and the same fence also checks the verified domain.
 return actor===undefined?{sql:"1",values:[]}:managedLifecycleRequestFence(env,siteId,actor,now);
}
async function adminStillAllowed(env:TimerEnv,siteId:string,actor:ManagedTimerActor|undefined,now:number):Promise<boolean>{
 if(actor===undefined)return env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled";
 if(!actor||typeof actor.userId!=="string"||!actor.userId||typeof actor.sessionHash!=="string"||!actor.sessionHash)return false;
 const authorization=adminFence(env,siteId,actor,now);
 return !!await env.DB.prepare("SELECT 1 AS authorized WHERE "+authorization.sql).bind(...authorization.values).first();
}
const activeSite=(db:DB,siteId:string)=>db.prepare("SELECT id FROM sites WHERE id=? AND status='active'").bind(siteId).first<{id:string}>();
const draftRead=(db:DB,siteId:string)=>db.prepare("SELECT draft_revision AS draftRevision,draft_json AS draftJson FROM chatbot_configs WHERE site_id=? AND EXISTS(SELECT 1 FROM sites WHERE id=chatbot_configs.site_id AND status='active')").bind(siteId).first<DraftRow>();
const rawRead=(db:DB,siteId:string)=>db.prepare("SELECT "+COLS+" FROM twitch_managed_chatbot_timer_activations WHERE site_id=? AND EXISTS(SELECT 1 FROM sites WHERE id=twitch_managed_chatbot_timer_activations.site_id AND status='active')").bind(siteId).first<TimerRow>();
// Local emergency control does not depend on timer text/config, the parent
// command proof, receipt diagnostics, or Twitch. Validate the minimal tuple
// from the active site before exposing a version capable of being paused.
type TimerControlRow=Pick<TimerRow,"siteId"|"commandActivationVersion"|"timerActivationVersion"|"draftRevision"|"paused"|"updatedAtMs">;
async function rawControlRead(db:DB,siteId:string):Promise<TimerControlRow|null>{
 const row=await db.prepare("SELECT site_id AS siteId,command_activation_version AS commandActivationVersion,timer_activation_version AS timerActivationVersion,draft_revision AS draftRevision,paused,updated_at_ms AS updatedAtMs FROM twitch_managed_chatbot_timer_activations WHERE site_id=? AND EXISTS(SELECT 1 FROM sites WHERE id=twitch_managed_chatbot_timer_activations.site_id AND status='active')").bind(siteId).first<TimerControlRow>();
 if(row&&(row.siteId!==siteId||!version(row.commandActivationVersion)||!version(row.timerActivationVersion)||!version(row.draftRevision)||(row.paused!==0&&row.paused!==1)||!clock(row.updatedAtMs)))throw Error("INVALID_MANAGED_TIMER_CONTROL_ROW");
 return row;
}
function sameControl(a:TimerControlRow|null,b:TimerControlRow|null):boolean{
 return a===null||b===null?a===b:a.siteId===b.siteId&&a.commandActivationVersion===b.commandActivationVersion&&a.timerActivationVersion===b.timerActivationVersion&&a.draftRevision===b.draftRevision&&a.paused===b.paused&&a.updatedAtMs===b.updatedAtMs;
}
const matchesEnv=(env:TimerEnv,a:ManagedCommandActivation)=>a.registration.callback===env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL&&a.registration.clientId===env.TWITCH_CLIENT_ID&&a.registration.botUserId===env.TWITCH_MANAGED_BOT_USER_ID;
const bound=(t:TimerRow,a:ManagedCommandActivation,now:number)=>t.paused===0&&t.siteId===a.registration.siteId&&t.attemptId===a.registration.attemptId&&t.channelUserId===a.registration.channelUserId&&t.commandActivationVersion===a.activationVersion&&t.draftRevision===a.draftRevision&&t.activatedAtMs>=a.activatedAtMs&&t.activatedAtMs<=now&&t.activatedAtMs===t.updatedAtMs&&version(t.timerActivationVersion);
function decode(t:TimerRow,config:ChatbotConfig,env:TimerEnv):ChatbotTimer[]|null{
 try{
  if(typeof t.timersJson!=="string"||t.timersJson.length>65536)return null;
  const raw:unknown=JSON.parse(t.timersJson);
  if(!Array.isArray(raw)||raw.length<1||raw.length>MAX_TIMERS)return null;
  const timers=raw.map(normalizeChatbotTimer);
  if(timers.some(x=>!x||!managedTimerSupported(x,config,managedTimerActivityReady(env))||x.channelId!==t.channelUserId||x.revision!==t.draftRevision)||new Set(timers.map(x=>x?.id)).size!==timers.length)return null;
  return timers as ChatbotTimer[];
 }catch{return null;}
}
function candidate(d:DraftRow|null,a:ManagedCommandActivation|null,env:TimerEnv):{code:string;timers:ChatbotTimer[]}{
 if(!d)return {code:"no_draft",timers:[]};
 if(!a||d.draftRevision!==a.draftRevision)return {code:"command_activation_required",timers:[]};
 try{
  const c=compileDraft(JSON.parse(d.draftJson),{siteId:a.registration.siteId,channelId:a.registration.channelUserId,botUserId:a.registration.botUserId},d.draftRevision);
  if(!c.ok||JSON.stringify(c.commands)!==JSON.stringify(a.config))return {code:"unsupported_draft",timers:[]};
  const enabled=c.draft.timers.filter(t=>t.enabled);
  if(!enabled.length)return {code:"no_timers",timers:[]};
  const timers=enabled.map(t=>normalizeChatbotTimer({...t,channelId:a.registration.channelUserId}));
  if(timers.some(t=>!t||!managedTimerSupported(t,c.commands,managedTimerActivityReady(env)))||JSON.stringify(timers).length>65536)return {code:"unsupported_draft",timers:[]};
  return {code:"ready",timers:timers as ChatbotTimer[]};
 }catch{return {code:"unsupported_draft",timers:[]};}
}
async function states(db:DB,t:TimerRow,projection:"base"|"diagnostics"|"fairness"="base",now=0):Promise<StateRow[]>{
 const diagnostics=projection==="diagnostics",fairness=projection==="fairness";
 const result=await db.prepare(`SELECT timer_id AS timerId,last_processed_ms AS lastProcessedAt,last_success_ms AS lastSuccessAt,rotation_json AS rotationJson
  ${diagnostics?",(SELECT state FROM twitch_managed_chatbot_timer_receipts r WHERE r.site_id=s.site_id AND r.channel_user_id=? AND r.timer_id=s.timer_id AND r.scheduled_at_ms=s.last_processed_ms ORDER BY r.reserved_at_ms DESC LIMIT 1) AS lastResult,(SELECT reason FROM twitch_managed_chatbot_timer_receipts r WHERE r.site_id=s.site_id AND r.channel_user_id=? AND r.timer_id=s.timer_id AND r.scheduled_at_ms=s.last_processed_ms ORDER BY r.reserved_at_ms DESC LIMIT 1) AS lastReason":""}
  ${fairness?",(SELECT r.reserved_at_ms FROM twitch_managed_chatbot_timer_receipts r WHERE r.site_id=s.site_id AND r.channel_user_id=? AND r.timer_id=s.timer_id AND r.reserved_at_ms>=? AND r.reserved_at_ms<=? AND r.scheduled_at_ms<=s.last_processed_ms AND (r.reason IS NULL OR r.reason<>'shared-timer-spacing') ORDER BY r.reserved_at_ms DESC LIMIT 1) AS lastServiceAt":""}
  FROM twitch_managed_chatbot_timer_states s WHERE site_id=? AND activation_version=? AND EXISTS(SELECT 1 FROM sites WHERE id=s.site_id AND status='active') LIMIT 31`).bind(...(diagnostics?[t.channelUserId,t.channelUserId]:fairness?[t.channelUserId,Math.max(0,now-RETENTION),now]:[]),t.siteId,t.timerActivationVersion).all<StateRow>();
 if(!result.success||result.results.length>MAX_TIMERS)throw Error("INVALID_MANAGED_TIMER_STATES");
 return result.results;
}
export type ManagedTimerStatus=Readonly<{status:"active"|"paused"|"unavailable";active:boolean;paused:boolean;timerActivationVersion:number;commandActivationVersion:number;draftRevision:number;activeRevision:number|null;code:string;canActivate:boolean;eligibilityCode:string;timerCount:number;
 timers:readonly Readonly<{id:string;nextDueAt:number|null;lastProcessedAt:number|null;lastSuccessAt:number|null;lastResult:string|null;lastReason:string|null}>[];comparison?:ManagedTimerComparison|null}>;
const status=(code:string,d:DraftRow|null=null,t:TimerControlRow|null=null,commandVersion=0,active=false,canActivate=false,eligibilityCode=code,timerCount=0,timers:ManagedTimerStatus["timers"]=[]):ManagedTimerStatus=>freeze({code,status:active?"active":t?.paused===1?"paused":"unavailable",active,paused:t?.paused!==0,timerActivationVersion:t?.timerActivationVersion??0,commandActivationVersion:commandVersion,draftRevision:d?.draftRevision??0,activeRevision:t?.draftRevision??null,canActivate,eligibilityCode,timerCount,timers});
export async function readManagedTimerStatus(env:TimerEnv,siteId:string,now=Date.now(),includeComparison=false):Promise<ManagedTimerStatus>{
 if(!managedTenantRuntimeAllowed(env,siteId)||!clock(now))return status("invalid");
 const started=Date.now();
 let d:DraftRow|null=null,control:TimerControlRow|null=null;
 try{
  if(!await activeSite(env.DB,siteId))return status("invalid");
  if(env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY==="enabled")control=await rawControlRead(env.DB,siteId);
  d=await draftRead(env.DB,siteId);
  if(env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY!=="enabled")return status("disabled",d);
  const ready=gate(env);
  if(ready!=="ready")return status(ready,d,control);
  const t=await rawRead(env.DB,siteId);
  // The detailed row must belong to the same exact local control tuple.
  // A concurrent release change can be refreshed, never called active here.
  if(!sameControl(control,t))return status("revision_conflict",d);
  const a=await readManagedCommandActivation(env.DB,siteId,now);
  const valid=a&&matchesEnv(env,a)?a:null,c=candidate(d,valid,env);
  const timers=t&&valid?decode(t,valid.config,env):null;
  const active=!!(t&&valid&&bound(t,valid,now)&&timers),eligible=c.code==="ready",canActivate=eligible&&(!active||t?.draftRevision!==d?.draftRevision);
  const rows=active&&t?await states(env.DB,t,"diagnostics"):[];
  const items=active&&timers?timers.map(timer=>{
   const s=rows.find(x=>x.timerId===timer.id);
   return {id:timer.id,nextDueAt:nextChatbotTimerOccurrence(timer,now)?.scheduledAt??null,lastProcessedAt:s?.lastProcessedAt??null,lastSuccessAt:s?.lastSuccessAt??null,lastResult:s?.lastResult??null,lastReason:s?.lastReason??null};
  }):[];
  const code=active?"active":t?.paused===1?(eligible?"paused":c.code):t?"connection_changed":eligible?"not_activated":c.code;
  const result=status(code,d,t,a?.activationVersion??0,active,canActivate,active&&!canActivate?"already_active":c.code,active?timers!.length:c.timers.length,items);
  if(!includeComparison)return result;
  // Comparison has its own exact read fence. A failure is not an excuse to
  // remove the independently verified emergency control or to infer equality.
  let comparison:ManagedTimerComparison|null=null;
  if(active&&t&&valid&&timers&&d&&typeof d.draftJson==="string"&&d.draftJson.length<=65536){try{
   const compiled=compileDraft(JSON.parse(d.draftJson),{siteId:valid.registration.siteId,channelId:valid.registration.channelUserId,botUserId:valid.registration.botUserId},d.draftRevision);
   if(compiled.ok){
    const versions={draftRevision:d.draftRevision,releaseRevision:t.draftRevision,timerActivationVersion:t.timerActivationVersion,commandActivationVersion:t.commandActivationVersion};
    const projected=compareManagedTimerRelease(timers,compiled.draft.timers,valid.config,compiled.commands,versions,managedTimerActivityReady(env));
    if(projected){const at=now+Math.max(0,Date.now()-started),f=managedCommandActivationFence(valid,at),tf=timerFence(t);if(f.sql!=="0"&&await env.DB.prepare("SELECT 1 AS verified WHERE "+f.sql+" AND "+tf.sql+" AND EXISTS(SELECT 1 FROM chatbot_configs WHERE site_id=? AND draft_revision=? AND draft_json=?)").bind(...f.values,...tf.values,siteId,d.draftRevision,d.draftJson).first())comparison=projected;}
   }
  }catch{/* fail closed, leave independent runtime controls unchanged */}}
  return freeze({...result,comparison});
 // Correlation/config/receipt diagnostics are optional for durable control.
 // Do not turn known unpaused storage into a fake paused/no-version status.
 }catch{return status("storage_unavailable",d,control);}
}
export async function activateManagedTimers(env:TimerEnv,siteId:string,expectedDraftRevision:number,expectedCommandActivationVersion:number,expectedTimerActivationVersion:number,now=Date.now(),actor?:ManagedTimerActor):Promise<ManagedTimerStatus>{
 if(!managedTenantRuntimeAllowed(env,siteId)||!clock(now)||!version(expectedDraftRevision)||!version(expectedCommandActivationVersion)||!version(expectedTimerActivationVersion,0))return status("invalid");
 const ready=gate(env);if(ready!=="ready")return status(ready);
 const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
 try{
  if(!await activeSite(env.DB,siteId))return status("invalid");
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  const d=await draftRead(env.DB,siteId),t=await rawRead(env.DB,siteId),a=await readManagedCommandActivation(env.DB,siteId,actualNow());
  if(!d||d.draftRevision!==expectedDraftRevision||(t?.timerActivationVersion??0)!==expectedTimerActivationVersion)return status("revision_conflict",d,t,a?.activationVersion??0);
  if(!a||!matchesEnv(env,a)||a.draftRevision!==expectedDraftRevision)return status("command_activation_required",d,t,a?.activationVersion??0);
  if(a.activationVersion!==expectedCommandActivationVersion)return status("revision_conflict",d,t,a.activationVersion);
  const c=candidate(d,a,env);
  if(t&&bound(t,a,actualNow())&&decode(t,a.config,env)){
   const current=await readManagedTimerStatus(env,siteId,actualNow());
   if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
   return current.active&&current.timerActivationVersion===expectedTimerActivationVersion&&current.activeRevision===expectedDraftRevision&&current.commandActivationVersion===expectedCommandActivationVersion?freeze({...current,code:"already_active"}):status("revision_conflict",d,t,a.activationVersion);
  }
  if(c.code!=="ready")return status(c.code,d,t,a.activationVersion);
  const stillAuthorized=actor?()=>adminStillAllowed(env,siteId,actor,actualNow()):undefined;
  const reconciled=await reconcileManagedBotRegistration(env,siteId,actualNow(),stillAuthorized,actor);
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  if(reconciled.code!=="provider_enabled")return status(reconciled.code,d,t,a.activationVersion);
  const at=actualNow(),f=managedCommandActivationFence(a,at);
  if(!clock(at)||!managedTenantRuntimeAllowed(env,siteId)||gate(env)!=="ready"||!matchesEnv(env,a))return status("connection_changed",d,t,a.activationVersion);
  const authorization=adminFence(env,siteId,actor,at);
  const result=await env.DB.prepare(`INSERT INTO twitch_managed_chatbot_timer_activations(site_id,command_activation_version,timer_activation_version,draft_revision,attempt_id,channel_user_id,timers_json,paused,activated_at_ms,updated_at_ms)
   SELECT ?,?,?,?,?,?,?,0,?,? WHERE ${f.sql} AND ${authorization.sql}
   AND EXISTS(SELECT 1 FROM chatbot_configs WHERE site_id=? AND draft_revision=? AND draft_json=?)
   AND ((?=0 AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_activations WHERE site_id=?))
    OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_activations WHERE site_id=? AND timer_activation_version=? AND updated_at_ms<=?))
   ON CONFLICT(site_id) DO UPDATE SET command_activation_version=excluded.command_activation_version,timer_activation_version=excluded.timer_activation_version,
   draft_revision=excluded.draft_revision,attempt_id=excluded.attempt_id,channel_user_id=excluded.channel_user_id,timers_json=excluded.timers_json,paused=0,activated_at_ms=excluded.activated_at_ms,updated_at_ms=excluded.updated_at_ms
   WHERE twitch_managed_chatbot_timer_activations.timer_activation_version=?`)
   .bind(siteId,a.activationVersion,expectedTimerActivationVersion+1,d.draftRevision,a.registration.attemptId,a.registration.channelUserId,JSON.stringify(c.timers),at,at,
    ...f.values,...authorization.values,siteId,d.draftRevision,d.draftJson,expectedTimerActivationVersion,siteId,siteId,expectedTimerActivationVersion,at,expectedTimerActivationVersion).run();
  if(result.meta.changes<1)return await adminStillAllowed(env,siteId,actor,actualNow())?status("revision_conflict",await draftRead(env.DB,siteId),await rawRead(env.DB,siteId),a.activationVersion):status("authorization_changed");
  const read=await readManagedTimerStatus(env,siteId,actualNow());
  return read.timerActivationVersion===expectedTimerActivationVersion+1&&read.activeRevision===expectedDraftRevision&&read.commandActivationVersion===expectedCommandActivationVersion?read:status("revision_conflict",await draftRead(env.DB,siteId),await rawRead(env.DB,siteId),a.activationVersion);
 }catch{return status("storage_unavailable");}
}
export async function pauseManagedTimers(env:TimerEnv,siteId:string,expectedTimerActivationVersion:number,now=Date.now(),actor?:ManagedTimerActor):Promise<ManagedTimerStatus>{
 if(!managedTenantRuntimeAllowed(env,siteId)||!clock(now)||!version(expectedTimerActivationVersion))return status("invalid");
 if(env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY!=="enabled")return status("disabled");
 const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
 try{
  if(!await activeSite(env.DB,siteId))return status("invalid");
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  const t=await rawControlRead(env.DB,siteId);
  if(!t||t.timerActivationVersion!==expectedTimerActivationVersion||now<t.updatedAtMs)return status("revision_conflict",null,t);
  const pausedVersion=t.paused===1?expectedTimerActivationVersion:expectedTimerActivationVersion+1;
  if(t.paused===0){
   const authorization=adminFence(env,siteId,actor,actualNow());
   const result=await env.DB.prepare(`UPDATE twitch_managed_chatbot_timer_activations SET paused=1,timer_activation_version=timer_activation_version+1,updated_at_ms=? WHERE site_id=? AND timer_activation_version=? AND paused=0 AND updated_at_ms=? AND EXISTS(SELECT 1 FROM sites WHERE sites.id=twitch_managed_chatbot_timer_activations.site_id AND status='active') AND ${authorization.sql}`).bind(now,siteId,expectedTimerActivationVersion,t.updatedAtMs,...authorization.values).run();
   // D1 changes can include the activation trigger's timer-state cleanup.
   // The primary-key CAS and exact post-read, not total changes, prove the row.
   if(result.meta.changes<1)return await adminStillAllowed(env,siteId,actor,actualNow())?status("revision_conflict",null,await rawControlRead(env.DB,siteId)):status("authorization_changed");
  }
  // Optional detailed projection must not undo an exact durable pause.
  // Re-read that control tuple and the initiating actor after projection;
  // an idempotent request must never claim a concurrently newer release.
  const read=await readManagedTimerStatus(env,siteId,actualNow());
  const persisted=await rawControlRead(env.DB,siteId);
  if(!await adminStillAllowed(env,siteId,actor,actualNow()))return status("authorization_changed");
  if(!sameControl({...t,paused:1,timerActivationVersion:pausedVersion,updatedAtMs:t.paused===1?t.updatedAtMs:now},persisted))return status("revision_conflict",null,persisted);
  return read.paused&&read.timerActivationVersion===pausedVersion&&read.activeRevision===t.draftRevision
   ?freeze({...read,code:"paused",status:"paused",active:false,paused:true})
   :status("paused",null,persisted,0,false,false,"storage_unavailable");
 }catch{return status("storage_unavailable");}
}

// Bounded, explicitly selected active-site scan. Calendar policy emits only the newest
// occurrence, never a backlog; reactivation never enables historical times.
export type ManagedDueTimer=Readonly<{activation:ManagedCommandActivation;timerActivationVersion:number;timerActivatedAtMs:number;timer:ChatbotTimer;scheduledAt:number;occurrenceKey:string;lastProcessedAt:number|null;lastSuccessAt:number|null;rotationState:ChatbotTimerRotationState|null}>;
const dueRows=new WeakMap<ManagedDueTimer,{snapshot:TimerRow;state:StateRow|null}>();
export async function readDueManagedTimers(env:TimerEnv,siteId:string,now:number,limit=3):Promise<readonly ManagedDueTimer[]>{
 if(!managedTenantRuntimeAllowed(env,siteId)||!clock(now)||gate(env)!=="ready"||!Number.isInteger(limit)||limit<1||limit>3)return [];
 const a=await readManagedCommandActivation(env.DB,siteId,now);
 if(!a||!matchesEnv(env,a))return [];
 const t=await rawRead(env.DB,siteId);if(!t||!bound(t,a,now))return [];
 const timers=decode(t,a.config,env);if(!timers)return [];
 const stored=await states(env.DB,t,"fairness",now);
 const rows:ManagedDueTimer[]=[];
 const lastService=new Map<string,number>();
 for(const timer of timers){
  const occ=latestChatbotTimerOccurrence(timer,now),s=stored.find(x=>x.timerId===timer.id)??null;
  if(!occ||occ.scheduledAt<=t.activatedAtMs||(s&&occ.scheduledAt<=s.lastProcessedAt))continue;
  const rotationState:ChatbotTimerRotationState|null=s?.rotationJson?JSON.parse(s.rotationJson):null;
  const row=freeze({activation:a,timerActivationVersion:t.timerActivationVersion,timerActivatedAtMs:t.activatedAtMs,timer,scheduledAt:occ.scheduledAt,occurrenceKey:occ.occurrenceKey,lastProcessedAt:s?.lastProcessedAt??null,lastSuccessAt:s?.lastSuccessAt??null,rotationState});
  // Shared-spacing losers accrue service debt rather than repeatedly
  // yielding to a high-priority winner. Other skips/attempts consume one
  // turn (so forever-ineligible timers cannot monopolize the scan). Keep
  // priority for equally served timers. All history is local to this exact
  // site/channel; old/pruned receipts safely fall back to the activation
  // and last confirmed success. Never re-open any consumed occurrence.
  lastService.set(timer.id,Math.max(t.activatedAtMs,s?.lastServiceAt??0,s?.lastSuccessAt??0));
  dueRows.set(row,{snapshot:t,state:s});rows.push(row);
 }
 return Object.freeze(rows.sort((x,y)=>lastService.get(x.timer.id)!-lastService.get(y.timer.id)!||y.timer.priority-x.timer.priority||(x.lastProcessedAt??-1)-(y.lastProcessedAt??-1)||x.scheduledAt-y.scheduledAt||x.timer.id.localeCompare(y.timer.id)).slice(0,limit));
}
function timerFence(t:TimerRow){
 return {sql:`EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_activations WHERE site_id=? AND command_activation_version=? AND timer_activation_version=? AND draft_revision=? AND attempt_id=? AND channel_user_id=? AND timers_json=? AND paused=0 AND activated_at_ms=? AND updated_at_ms=?)`,
 values:[t.siteId,t.commandActivationVersion,t.timerActivationVersion,t.draftRevision,t.attemptId,t.channelUserId,t.timersJson,t.activatedAtMs,t.updatedAtMs]};
}
function decision(row:ManagedDueTimer,now:number,random:number,stream?:ChatbotStreamContext,provisional=false){
 const evidence=stream&&isFreshChatbotStreamContext(stream,now)?stream:undefined;
 return decideChatbotTimerRun(provisional?managedTimerProvisionalPolicy(row.timer):managedTimerLocalPolicy(row.timer),{now,activeRevision:row.activation.draftRevision,killSwitch:false,channelId:row.activation.registration.channelUserId,liveState:evidence?.liveState??"unknown",gameId:evidence?.gameId??null,titleExact:evidence?.titleExact??null,
 lastProcessedScheduledAt:row.lastProcessedAt,lastSuccessAt:row.lastSuccessAt,rotationState:row.rotationState,remainingMessages:1,random});
}
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
export type ManagedTimerReservation=Readonly<{siteId:string;channelUserId:string;attemptId:string;commandActivationVersion:number;timerActivationVersion:number;draftRevision:number;timerId:string;scheduledAt:number;occurrenceKey:string;nonce:string;reservedAtMs:number;leaseUntilMs:number}>;
const reservations=new WeakMap<ManagedTimerReservation,{row:ManagedDueTimer;random:number;message:string;commandId:string|null;itemId:string}>();
type Claim=Readonly<{claimed:boolean;reservation?:ManagedTimerReservation;message?:string;commandId?:string|null;itemId?:string;reason?:string}>;
const denied=(reason:string):Claim=>Object.freeze({claimed:false,reason});
const exactReceipt="site_id=? AND channel_user_id=? AND attempt_id=? AND command_activation_version=? AND timer_activation_version=? AND draft_revision=? AND timer_id=? AND scheduled_at_ms=? AND occurrence_key=? AND nonce=? AND reserved_at_ms=? AND lease_until_ms=?";
const receiptValues=(r:ManagedTimerReservation)=>[r.siteId,r.channelUserId,r.attemptId,r.commandActivationVersion,r.timerActivationVersion,r.draftRevision,r.timerId,r.scheduledAt,r.occurrenceKey,r.nonce,r.reservedAtMs,r.leaseUntilMs];
export async function reserveManagedTimerRun(env:TimerEnv,row:ManagedDueTimer,now:number,random:number):Promise<Claim>{
 const trusted=dueRows.get(row);
 if(!trusted||!clock(now)||!managedTenantRuntimeAllowed(env,row.activation.registration.siteId)||gate(env)!=="ready"||!matchesEnv(env,row.activation)||!Number.isFinite(random)||random<0||random>=1)return denied("invalid");
 const {snapshot:t,state:s}=trusted,a=row.activation,f=managedCommandActivationFence(a,now),tf=timerFence(t);
 const d=decision(row,now,random,undefined,true);
 if(!d.occurrence||d.occurrence.scheduledAt!==row.scheduledAt||d.occurrence.occurrenceKey!==row.occurrenceKey)return denied("occurrence-changed");
 const resolved=d.decision==="run"?resolveManagedTimerRotationItem(row.timer,d.message,a.config):null;
 const intent=d.decision==="run"&&resolved&&managedTimerSupported(row.timer,a.config,managedTimerActivityReady(env))?{...resolved,rotation:JSON.stringify(d.nextRotationState)}:null;
 const reason=d.decision==="skip"?d.reason:intent?null:"unsupported-message";
 const key=nonce();
 // One atomic statement, including prior marker equality and shared cross-
 // ledger budgets. A blocked or missed occurrence is durably consumed.
 const stateFence=s?`EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_states WHERE site_id=? AND timer_id=? AND activation_version=? AND last_processed_ms=? AND last_success_ms IS ? AND rotation_json IS ?)`:
 "NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_states WHERE site_id=? AND timer_id=?)";
 const stateValues=s?[t.siteId,row.timer.id,t.timerActivationVersion,s.lastProcessedAt,s.lastSuccessAt,s.rotationJson]:[t.siteId,row.timer.id];
 try{
  const policy=row.timer.activity;
  if(policy&&!managedTimerActivityReady(env))return denied("activity-unavailable");
  const scoped=policy?managedActivityStats(t,await managedActivityScope(env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET,t),policy,now):null;
  if(!managedTenantRuntimeAllowed(env,t.siteId)||policy&&!managedTimerActivityReady(env))return denied("activity-unavailable");
  const statsCte=scoped?`, activityStats AS (${scoped.sql})`:"";
  const activityDecision=policy?`WHEN (SELECT messages FROM activityStats)<? THEN 'insufficient-messages'
   WHEN (SELECT contributors FROM activityStats)<? THEN 'insufficient-contributors'`:"";
  const result=await env.DB.prepare(`WITH p(s,n,m,d,g,c,ch,tid) AS (VALUES(?,?,?,?,?,?,?,?))${statsCte}, decision AS (
   SELECT CASE WHEN ? IS NOT NULL THEN ?
   WHEN EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts r,p WHERE r.site_id=p.s AND r.reserved_at_ms>=p.g-${LEASE} AND r.state<>'skipped' AND ${timerSpacingEnd}>=p.g) THEN 'shared-timer-spacing'
   WHEN EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts r,p WHERE r.site_id=p.s AND r.channel_user_id=p.ch AND r.timer_id=p.tid AND r.state<>'skipped' AND r.reserved_at_ms>p.c) THEN 'cooldown'
   WHEN EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts r,p WHERE r.state='rate_limited' AND r.finalized_at_ms>=p.m)
    OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts r,p WHERE r.state='rate_limited' AND r.finalized_at_ms>=p.m) THEN 'rate-limited'
   WHEN (SELECT count(*) FROM twitch_managed_chatbot_command_receipts r,p WHERE r.command_id IS NOT NULL AND r.reserved_at_ms>=p.m)
    +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts r,p WHERE r.state<>'skipped' AND r.reserved_at_ms>=p.m)>=10
    OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts r,p WHERE r.command_id IS NOT NULL AND r.reserved_at_ms>=p.d)
    +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts r,p WHERE r.state<>'skipped' AND r.reserved_at_ms>=p.d)>=500 THEN 'budget-exhausted'
   ${activityDecision}
   ELSE NULL END AS why)
   INSERT INTO twitch_managed_chatbot_timer_receipts(site_id,channel_user_id,timer_id,scheduled_at_ms,occurrence_key,attempt_id,command_activation_version,timer_activation_version,draft_revision,nonce,state,reason,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms,next_rotation_json)
   SELECT ?,?,?,?,?,?,?,?,?,?,CASE WHEN why IS NULL THEN 'reserved' ELSE 'skipped' END,why,?,?,?,CASE WHEN why IS NULL THEN NULL ELSE ? END,CASE WHEN why IS NULL THEN ? ELSE NULL END FROM decision
   WHERE ${f.sql} AND ${tf.sql} AND ${stateFence}
   AND (SELECT count(*) FROM twitch_managed_chatbot_timer_receipts,p WHERE site_id=p.s AND reserved_at_ms>=p.d)<2000
   ON CONFLICT DO NOTHING`)
   .bind(t.siteId,now,now-MINUTE,now-DAY,now-SHARED_TIMER_GAP_MS,now-row.timer.cooldownSeconds*1000,t.channelUserId,row.timer.id,...(scoped?.args??[]),reason,reason,...(policy?[policy.minMessages,policy.minContributors]:[]),
    t.siteId,t.channelUserId,row.timer.id,row.scheduledAt,row.occurrenceKey,t.attemptId,t.commandActivationVersion,t.timerActivationVersion,t.draftRevision,key,now,now+LEASE,now+RETENTION,now,intent?.rotation??null,
    ...f.values,...tf.values,...stateValues).run();
  if(result.meta.changes<1)return denied("blocked");
  const inserted=await env.DB.prepare("SELECT state,reason FROM twitch_managed_chatbot_timer_receipts WHERE site_id=? AND nonce=?").bind(t.siteId,key).first<{state:string;reason:string|null}>();
  if(inserted?.state!=="reserved"||!intent)return Object.freeze({claimed:true,reason:inserted?.reason??"blocked"});
  const reservation=freeze({siteId:t.siteId,channelUserId:t.channelUserId,attemptId:t.attemptId,commandActivationVersion:t.commandActivationVersion,timerActivationVersion:t.timerActivationVersion,draftRevision:t.draftRevision,timerId:row.timer.id,scheduledAt:row.scheduledAt,occurrenceKey:row.occurrenceKey,nonce:key,reservedAtMs:now,leaseUntilMs:now+LEASE});
  const {message,commandId,itemId}=intent;
  reservations.set(reservation,{row,random,message,commandId,itemId});return Object.freeze({claimed:true,reservation,message,commandId,itemId});
 }catch{return denied("storage-unavailable");}
}
export async function confirmManagedTimerSendCurrent(env:TimerEnv,row:ManagedDueTimer,reservation:ManagedTimerReservation,now:number,stream?:ChatbotStreamContext,context?:ManagedTimerTenantContext):Promise<boolean>{
 const trusted=dueRows.get(row),claim=reservations.get(reservation);
 if(!trusted||claim?.row!==row||!managedTenantRuntimeAllowed(env,reservation.siteId)||!clock(now)||now<reservation.reservedAtMs||now>=reservation.leaseUntilMs||gate(env)!=="ready"||!matchesEnv(env,row.activation))return false;
 const d=decision(row,now,claim.random,stream);
 if(d.decision!=="run"||d.occurrence.scheduledAt!==reservation.scheduledAt||d.occurrence.occurrenceKey!==reservation.occurrenceKey)return false;
 const m=resolveManagedTimerRotationItem(row.timer,d.message,row.activation.config);
 if(!m||m.commandId!==claim.commandId||m.itemId!==claim.itemId||m.message!==claim.message||!renderManagedTimerText(m.message,stream,now,context?.variables))return false;
 const f=managedCommandActivationFence(row.activation,now),tf=timerFence(trusted.snapshot),sf=managedTimerStreamFinalFence(row.timer,m.message,stream,reservation.siteId,reservation.channelUserId,now);
 try{
  const policy=row.timer.activity;
  if(policy&&!managedTimerActivityReady(env))return false;
  const scoped=policy?managedActivityStats(trusted.snapshot,await managedActivityScope(env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET,trusted.snapshot),policy,now,reservation.leaseUntilMs):null;
  if(!managedTenantRuntimeAllowed(env,reservation.siteId)||policy&&!managedTimerActivityReady(env))return false;
  const activityFence=scoped&&policy?{sql:`EXISTS(SELECT 1 FROM (${scoped.sql}) WHERE messages>=? AND contributors>=?)`,args:[...scoped.args,policy.minMessages,policy.minContributors]}:{sql:"1",args:[]};
  const cf=managedTimerTenantContextFinalFence(env,context,reservation.siteId,reservation.channelUserId,row.activation.registration.callback,m.message,now,reservation.leaseUntilMs);
  if(cf.sql==="0")return false;
  // D1 uses expression depth 100. Materialize independent eligibility
  // inside the same atomic statement before joining to the exact receipt;
  // the split avoids multiplying trigger/stream/fence expression depth.
  const result=await env.DB.prepare(`WITH commandEligibility AS MATERIALIZED(SELECT 1 WHERE ${f.sql}),
   contextEligibility AS MATERIALIZED(SELECT 1 WHERE ${cf.sql}),
   localEligibility AS MATERIALIZED(SELECT 1 WHERE ${tf.sql} AND ${sf.sql} AND ${activityFence.sql}
   AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_states s WHERE s.site_id=? AND s.timer_id=? AND s.activation_version=? AND s.last_processed_ms=?)
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=?)
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=?))
   UPDATE twitch_managed_chatbot_timer_receipts SET state='sending' FROM commandEligibility,contextEligibility,localEligibility WHERE ${exactReceipt} AND state='reserved' AND lease_until_ms>?
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts r,(SELECT ? AS cutoff) spacing WHERE r.site_id=twitch_managed_chatbot_timer_receipts.site_id AND r.reserved_at_ms>=spacing.cutoff-${LEASE} AND r.nonce<>twitch_managed_chatbot_timer_receipts.nonce AND r.state<>'skipped' AND ${timerSpacingEnd}>=spacing.cutoff)`)
   .bind(...f.values,...cf.args,...tf.values,...sf.args,...activityFence.args,reservation.siteId,reservation.timerId,reservation.timerActivationVersion,reservation.scheduledAt,now-MINUTE,now-MINUTE,...receiptValues(reservation),now,now-SHARED_TIMER_GAP_MS).run();
  return result.meta.changes>=1;
 }catch{return false;}
}
export type ManagedTimerFinalState="sent"|"dropped"|"rejected"|"rate_limited"|"uncertain"|"cancelled";
export async function finalizeManagedTimerSend(env:TimerEnv,row:ManagedDueTimer,reservation:ManagedTimerReservation,state:ManagedTimerFinalState,now:number):Promise<boolean>{
 if(reservations.get(reservation)?.row!==row||!site(reservation.siteId)||!clock(now)||now<reservation.reservedAtMs||!["sent","dropped","rejected","rate_limited","uncertain","cancelled"].includes(state))return false;
 try{
  const result=await env.DB.prepare(`UPDATE twitch_managed_chatbot_timer_receipts SET state=?,finalized_at_ms=? WHERE ${exactReceipt}
   AND (state='sending' OR (state='reserved' AND ? IN ('cancelled','uncertain')))`).bind(state,now,...receiptValues(reservation),state).run();
  if(result.meta.changes>=1){reservations.delete(reservation);return true;}
  return false;
 }catch{return false;}
}
/** Bounded removal of expired receipt metadata. Never gated by runtime on/off. */
export async function purgeManagedTimerReceipts(db:DB,siteId:string,now=Date.now()):Promise<number>{
 if(!site(siteId)||!clock(now))return 0;
 try{const result=await db.prepare(`DELETE FROM twitch_managed_chatbot_timer_receipts WHERE rowid IN
 (SELECT rowid FROM twitch_managed_chatbot_timer_receipts WHERE site_id=? AND expires_at_ms<=? ORDER BY expires_at_ms LIMIT 200)`).bind(siteId,now).run();return result.meta.changes??0;}catch{return 0;}
}

/** Only the caller's verified, projected local source event is admissible.
 * The immutable parent proof and exact timer snapshot are checked again in the
 * atomic INSERT. This is separate from command/receipt dedup, so normal chat
 * and commands are counted once regardless of whether a reply was planned. */
export async function recordManagedTimerActivity(env:TimerEnv,a:ManagedCommandActivation,event:TwitchChatbotInboundEvent,deliveryId:string,now=Date.now()):Promise<boolean>{
 if(!managedTimerActivityReady(env)||gate(env)!=="ready"||!clock(now)||!event?.verified||event.platform!=="twitch"||!managedTenantRuntimeAllowed(env,event.siteId)||
  event.siteId!==a.registration.siteId||event.channelId!==a.registration.channelUserId||!matchesEnv(env,a)||
  (event.sourceChannelId!==null&&event.sourceChannelId!==event.channelId)||event.userId===a.registration.botUserId||a.config.automationUserIds.includes(event.userId)||
  !/^[1-9]\d{0,31}$/u.test(event.userId)||!/^[A-Za-z0-9_-]{1,128}$/u.test(event.messageId)||!/^[A-Za-z0-9_-]{1,128}$/u.test(deliveryId)||
  !clock(event.occurredAtMs)||event.occurredAtMs<a.activatedAtMs||event.occurredAtMs>now||event.occurredAtMs<now-MINUTE)return false;
 try{
  const f=managedCommandActivationFence(a,now);if(f.sql==="0")return false;
  const day=Math.floor(now/DAY);
  const limit=await env.DB.prepare("SELECT utc_day AS day,accepted_count AS accepted,retained_count AS retained FROM twitch_managed_chatbot_timer_activity_v2_limits WHERE site_id=?").bind(event.siteId).first<{day:number;accepted:number;retained:number}>();
  if(limit&&(limit.retained>=MANAGED_TIMER_ACTIVITY_MAX_ROWS||limit.day>day||(limit.day===day&&limit.accepted>=MANAGED_TIMER_ACTIVITY_DAILY_CAP)))return false;
  const t=await rawRead(env.DB,event.siteId);
  if(!t||!bound(t,a,now)||event.occurredAtMs<t.activatedAtMs||!decode(t,a.config,env)?.some(timer=>timer.activity!==null))return false;
  const tf=timerFence(t),hash=await managedActivityHashes(env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET,t,event.messageId,deliveryId,event.userId);
  if(!managedTenantRuntimeAllowed(env,event.siteId)||!managedTimerActivityReady(env)||gate(env)!=="ready")return false;
  // Daily and total physical bound survive refresh/revisions. No cross-site
  // count, raw identifier, or message body is ever bound to D1.
  const result=await env.DB.prepare(`INSERT INTO twitch_managed_chatbot_timer_activity_v2(site_id,attempt_id,command_activation_version,timer_activation_version,draft_revision,scope_hash,message_hash,delivery_hash,contributor_hash,occurred_at_ms,received_at_ms,expires_at_ms)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE ${f.sql} AND ${tf.sql}
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_activity_v2_limits WHERE site_id=? AND (retained_count>=? OR utc_day>? OR (utc_day=? AND accepted_count>=?))) ON CONFLICT DO NOTHING`)
   .bind(t.siteId,t.attemptId,t.commandActivationVersion,t.timerActivationVersion,t.draftRevision,hash.scope,hash.message,hash.delivery,hash.contributor,event.occurredAtMs,now,now+MANAGED_TIMER_ACTIVITY_RETENTION_MS,
    ...f.values,...tf.values,t.siteId,MANAGED_TIMER_ACTIVITY_MAX_ROWS,day,day,MANAGED_TIMER_ACTIVITY_DAILY_CAP).run();
  return result.success&&result.meta.changes>=1;
 }catch{return false;}
}
/** Bounded site-local retention independent of the runtime on/off gate. */
export async function purgeManagedTimerActivity(db:DB,siteId:string,now=Date.now()):Promise<number>{
 if(!site(siteId)||!clock(now))return 0;
 try{const result=await db.prepare(`DELETE FROM twitch_managed_chatbot_timer_activity_v2 WHERE rowid IN
 (SELECT rowid FROM twitch_managed_chatbot_timer_activity_v2 WHERE site_id=? AND expires_at_ms<=? ORDER BY expires_at_ms LIMIT 200)`).bind(siteId,now).run();return result.meta.changes??0;}catch{return 0;}
}
