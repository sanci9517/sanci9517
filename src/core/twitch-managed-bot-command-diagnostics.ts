/** INT-011 49.7.A — bounded, redacted, local-only receipt diagnostics.
 * Counts observations in the durable ledger, not Twitch delivery guarantees.
 * No provider calls, writes, credentials, command text or individual IDs. */
import type {Env} from "../types/env";
import {isSiteId} from "./site-context";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedCommandRuntimeAvailability} from "./twitch-managed-bot-command-activation";
const DAY=86400000,MINUTE=60000,MAX_ROWS=4001,MAX_REVISIONS=20;
const KEYS=["ignored","reservedPending","reservedExpired","sendingPending","sendingExpired","sent","dropped","rejected","rateLimited","uncertain","cancelled"] as const;
type Bucket=typeof KEYS[number];
export type ManagedCommandCounts=Readonly<Record<Bucket,number>&{total:number}>;
type MutableCounts=Record<Bucket,number>&{total:number};
type Quota=Readonly<{used:number;limit:number;remaining:number|null}>;
type Revision=Readonly<{draftRevision:number;last24h:ManagedCommandCounts;last48h:ManagedCommandCounts}>;
type Activation=Readonly<{activationVersion:number;draftRevision:number;paused:boolean}>;
type Windows=Readonly<{last24h:ManagedCommandCounts;last48h:ManagedCommandCounts}>;
type Quotas=Readonly<{scope?:"commands_and_timers";receipts24h:Quota;sends24h:Quota;sendsMinute:Quota;rateLimitedLastMinute:boolean|null}>;
export type ManagedCommandDiagnostics=Readonly<{
 source:"stored_managed_command_receipts";code:"ready"|"disabled"|"storage_unavailable"|"invalid";
 runtimeGate:"ready"|"disabled"|"configuration_invalid";
 complete:boolean;sampledRows:number;futureRows:number;retentionBacklog:boolean;
 activation:Activation|null;windows:Windows|null;quotas:Quotas|null;
 revisions:readonly Revision[];omittedRevisions:number;
}>;
const SOURCE="stored_managed_command_receipts" as const;
const safeInt=(n:unknown,min=0,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const empty=():MutableCounts=>({total:0,ignored:0,reservedPending:0,reservedExpired:0,sendingPending:0,sendingExpired:0,sent:0,dropped:0,rejected:0,rateLimited:0,uncertain:0,cancelled:0});
function freezeCounts(v:MutableCounts):ManagedCommandCounts{return Object.freeze(v);}
function failure(code:ManagedCommandDiagnostics["code"],runtimeGate:ManagedCommandDiagnostics["runtimeGate"]):ManagedCommandDiagnostics{
 return Object.freeze({source:SOURCE,code,runtimeGate,complete:false,sampledRows:0,futureRows:0,retentionBacklog:false,activation:null,windows:null,quotas:null,revisions:Object.freeze([]),omittedRevisions:0});
}
type Row={kind:"meta"|"all"|"revision"|"timer_meta";draftRevision:number|null;bucket:string|null;last24h:number;last48h:number;revisionCount:number;receipts24h:number;sends24h:number;sendsMinute:number;rateRecent:number;futureRows:number;olderRows:number};
// The 0058 budget index bounds site + reserved-time scanning. MATERIALIZED
// ensures one sample is reused for every aggregate and no raw identifiers
// cross the SQL/Worker boundary. LIMIT 4001 detects beyond normal 48h cap.
const ROLLUP=`WITH recent AS MATERIALIZED(
 SELECT draft_revision,state,reserved_at_ms,lease_until_ms,finalized_at_ms,(command_id IS NOT NULL) AS attempted
 FROM twitch_managed_chatbot_command_receipts INDEXED BY twitch_managed_command_receipts_budget
 WHERE site_id=? AND reserved_at_ms>=?
 ORDER BY reserved_at_ms DESC LIMIT ${MAX_ROWS}
), bucketed AS MATERIALIZED(
 SELECT draft_revision,reserved_at_ms,
 CASE state
  WHEN 'reserved' THEN CASE WHEN lease_until_ms<=? THEN 'reservedExpired' ELSE 'reservedPending' END
  WHEN 'sending' THEN CASE WHEN lease_until_ms<=? THEN 'sendingExpired' ELSE 'sendingPending' END
  WHEN 'rate_limited' THEN 'rateLimited' ELSE state END AS bucket
 FROM recent WHERE reserved_at_ms<=?
), revision_list AS(
 SELECT draft_revision FROM bucketed GROUP BY draft_revision
 ORDER BY (draft_revision=?) DESC,draft_revision DESC LIMIT ${MAX_REVISIONS}
)
SELECT 'meta' AS kind,NULL AS draftRevision,NULL AS bucket,0 AS last24h,count(*) AS last48h,
 (SELECT count(DISTINCT draft_revision) FROM bucketed) AS revisionCount,
 coalesce(sum(reserved_at_ms>=?),0) AS receipts24h,
 coalesce(sum(attempted AND reserved_at_ms>=?),0) AS sends24h,
 coalesce(sum(attempted AND reserved_at_ms>=?),0) AS sendsMinute,
 coalesce(max(state='rate_limited' AND finalized_at_ms>=?),0) AS rateRecent,
 coalesce(sum(reserved_at_ms>?),0) AS futureRows,
 EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts INDEXED BY twitch_managed_command_receipts_budget WHERE site_id=? AND reserved_at_ms<? LIMIT 1) AS olderRows
 FROM recent
UNION ALL
 SELECT 'all',NULL,bucket,coalesce(sum(reserved_at_ms>=?),0),count(*),0,0,0,0,0,0,0
 FROM bucketed GROUP BY bucket
UNION ALL
 SELECT 'revision',draft_revision,bucket,coalesce(sum(reserved_at_ms>=?),0),count(*),0,0,0,0,0,0,0
 FROM bucketed WHERE draft_revision IN (SELECT draft_revision FROM revision_list)
 GROUP BY draft_revision,bucket`;
// Use the very same SQLite statement/snapshot for both ledgers. The timer
// budget index bounds scanning; on incomplete/future data remaining is unknown.
const TIMER_ROLLUP=` UNION ALL SELECT 'timer_meta',NULL,NULL,0,count(*),0,0,
 coalesce(sum(state<>'skipped' AND reserved_at_ms>=?),0),
 coalesce(sum(state<>'skipped' AND reserved_at_ms>=?),0),
 coalesce(max(state='rate_limited' AND finalized_at_ms>=?),0),
 coalesce(sum(reserved_at_ms>?),0),
 EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts INDEXED BY twitch_managed_timer_receipts_budget WHERE site_id=? AND reserved_at_ms<? LIMIT 1)
 FROM (SELECT state,reserved_at_ms,finalized_at_ms FROM twitch_managed_chatbot_timer_receipts INDEXED BY twitch_managed_timer_receipts_budget WHERE site_id=? AND reserved_at_ms>=? ORDER BY reserved_at_ms DESC LIMIT ${MAX_ROWS})`;
function quota(used:number,limit:number,complete:boolean):Quota{
 return Object.freeze({used,limit,remaining:complete?Math.max(0,limit-used):null});
}
function countRow(row:Row,into:{last24h:MutableCounts;last48h:MutableCounts}):boolean{
 if(!KEYS.includes(row.bucket as Bucket)||!safeInt(row.last24h,0,MAX_ROWS)||!safeInt(row.last48h,1,MAX_ROWS)||row.last24h>row.last48h)return false;
 const bucket=row.bucket as Bucket;
 if(into.last48h[bucket]!==0)return false; // duplicate aggregate rows
 into.last24h[bucket]=row.last24h;into.last48h[bucket]=row.last48h;
 into.last24h.total+=row.last24h;into.last48h.total+=row.last48h;
 return true;
}
type DiagnosticEnv=Env;
export async function readManagedCommandDiagnostics(env:DiagnosticEnv,siteId:string,now=Date.now()):Promise<ManagedCommandDiagnostics>{
 const runtimeGate=managedCommandRuntimeAvailability(env);
 if(!isSiteId(siteId)||!safeInt(now,0,Number.MAX_SAFE_INTEGER-DAY))return failure("invalid",runtimeGate);
 if(!managedTenantRuntimeAllowed(env,siteId))return failure("disabled",runtimeGate);
 // A disabled runtime may still have retained receipts. Schema-ready is the
 // sole read gate; do not query tables that do not exist on legacy installs.
 if(env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return failure("disabled",runtimeGate);
 try{
  if(!await env.DB.prepare("SELECT 1 AS active FROM sites WHERE id=? AND status='active'").bind(siteId).first())return failure("invalid",runtimeGate);
  const snapshot=await env.DB.prepare("SELECT activation_version AS activationVersion,draft_revision AS draftRevision,paused FROM twitch_managed_chatbot_command_activations a JOIN sites s ON s.id=a.site_id AND s.status='active' WHERE a.site_id=?").bind(siteId).first<{activationVersion:number;draftRevision:number;paused:number}>();
  if(snapshot&&(!safeInt(snapshot.activationVersion,1)||!safeInt(snapshot.draftRevision,1)||(snapshot.paused!==0&&snapshot.paused!==1)))return failure("storage_unavailable",runtimeGate);
  const activation:Activation|null=snapshot?Object.freeze({activationVersion:snapshot.activationVersion,draftRevision:snapshot.draftRevision,paused:snapshot.paused===1}):null;
  const combined=env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY==="enabled";
  const rows=(await env.DB.prepare(ROLLUP+(combined?TIMER_ROLLUP:"")).bind(siteId,now-2*DAY,now,now,now,activation?.draftRevision??0,
   now-DAY,now-DAY,now-MINUTE,now-MINUTE,now,siteId,now-2*DAY,now-DAY,now-DAY,...(combined?[now-DAY,now-MINUTE,now-MINUTE,now,siteId,now-2*DAY,siteId,now-2*DAY]:[])).all<Row>()).results;
  if(!Array.isArray(rows)||rows.length>1+Number(combined)+(MAX_REVISIONS+1)*KEYS.length)return failure("storage_unavailable",runtimeGate);
  const metas=rows.filter(r=>r.kind==="meta");
  if(metas.length!==1)return failure("storage_unavailable",runtimeGate);
  const meta=metas[0],timerMetas=rows.filter(r=>r.kind==="timer_meta"),timer=timerMetas[0];
  if(timerMetas.length!==Number(combined)||timer&&(!safeInt(timer.last48h,0,MAX_ROWS)||!safeInt(timer.sends24h,0,timer.last48h)||!safeInt(timer.sendsMinute,0,timer.sends24h)||!safeInt(timer.futureRows,0,timer.last48h)||!safeInt(timer.rateRecent,0,1)||!safeInt(timer.olderRows,0,1)))return failure("storage_unavailable",runtimeGate);
  if(!safeInt(meta.last48h,0,MAX_ROWS)||!safeInt(meta.revisionCount,0,MAX_ROWS)||!safeInt(meta.receipts24h,0,MAX_ROWS)||
    !safeInt(meta.sends24h,0,MAX_ROWS)||!safeInt(meta.sendsMinute,0,MAX_ROWS)||!safeInt(meta.futureRows,0,MAX_ROWS)||!safeInt(meta.rateRecent,0,1)||!safeInt(meta.olderRows,0,1)||
    meta.sendsMinute>meta.sends24h||meta.sends24h>meta.receipts24h||meta.receipts24h>meta.last48h||meta.futureRows>meta.receipts24h)return failure("storage_unavailable",runtimeGate);
  const total={last24h:empty(),last48h:empty()},byRevision=new Map<number,{last24h:MutableCounts;last48h:MutableCounts}>();
  for(const row of rows){
   if(row.kind==="meta"||row.kind==="timer_meta")continue;
   if(row.kind==="all"){if(!countRow(row,total))return failure("storage_unavailable",runtimeGate);continue;}
   if(row.kind!=="revision"||!safeInt(row.draftRevision,1))return failure("storage_unavailable",runtimeGate);
   let counts=byRevision.get(row.draftRevision);
   if(!counts){counts={last24h:empty(),last48h:empty()};byRevision.set(row.draftRevision,counts);}
   if(!countRow(row,counts))return failure("storage_unavailable",runtimeGate);
  }
  if(byRevision.size>MAX_REVISIONS||byRevision.size>meta.revisionCount||total.last48h.total!==meta.last48h-meta.futureRows||
    total.last24h.total!==meta.receipts24h-meta.futureRows||[...byRevision.values()].some(x=>x.last48h.total>total.last48h.total))return failure("storage_unavailable",runtimeGate);
  const complete=meta.last48h<MAX_ROWS&&meta.futureRows===0;
  const revisions=Object.freeze([...byRevision.entries()].sort((a,b)=>a[0]===activation?.draftRevision?-1:b[0]===activation?.draftRevision?1:b[0]-a[0])
   .map(([draftRevision,c])=>Object.freeze({draftRevision,last24h:freezeCounts(c.last24h),last48h:freezeCounts(c.last48h)})));
  const windows=Object.freeze({last24h:freezeCounts(total.last24h),last48h:freezeCounts(total.last48h)});
  // Runtime counts quota reservations even if cancelled, uncertain or
  // future-dated; report the same lower bound and withhold remaining on
  // incomplete/future data. An old retention backlog may contain a recently
  // finalized rate limit, so only report false when absence is provable.
  const quotaComplete=complete&&(!timer||timer.last48h<MAX_ROWS&&timer.futureRows===0);
  const quotas=Object.freeze({...(combined?{scope:"commands_and_timers" as const}:{}),receipts24h:quota(meta.receipts24h,2000,complete),sends24h:quota(meta.sends24h+(timer?.sends24h??0),500,quotaComplete),
   sendsMinute:quota(meta.sendsMinute+(timer?.sendsMinute??0),10,quotaComplete),rateLimitedLastMinute:meta.rateRecent===1||timer?.rateRecent===1?true:quotaComplete&&meta.olderRows===0&&(!timer||timer.olderRows===0)?false:null});
  return Object.freeze({source:SOURCE,code:"ready",runtimeGate,complete,sampledRows:meta.last48h,futureRows:meta.futureRows,retentionBacklog:meta.olderRows===1,
   activation,windows,quotas,revisions,omittedRevisions:meta.revisionCount-byRevision.size});
 }catch{return failure("storage_unavailable",runtimeGate);}
}
