import type {Env} from '../types/env';
import {isSiteId} from './site-context';
import {
 automaticCounterRefreshReady,COUNTER_GRANT_COLUMNS,COUNTER_GRANT_JOIN,COUNTER_SETTINGS_PREFIX,COUNTER_AUTO_QUEUE_PREFIX,counterSettingsKey,
 counterAutomaticConsentFence,counterAutomaticDue,combineCounterFences,counterCredential,counterGrantFence,counterIdentity,counterRecordWrite,
 parseCounterRecord,publicCounterReader,sameCounterGrant,validCounterGrant,type CounterGrant,type CounterReader,type CounterRecord
} from './twitch-public-counters';

// Platform-owned scheduler coordination only (no tenant payload/credentials).
// Not a public/admin settings key. A persisted exact-raw CAS limits duplicate
// cron deliveries across isolates to one operation slot per current minute.
export const PUBLIC_COUNTER_CRON_STATE_KEY='twitch-public-counter-scheduler:v1:cursor';
export const PUBLIC_COUNTER_CRON_SCAN_LIMIT=4;
export const PUBLIC_COUNTER_CRON_TENANTS_PER_SLOT=1;
const MINUTE=60_000;
const UPPER='twitch-public-counter-auto:v1;'; // BINARY lexical bound, never a full scan
const MINUTES_PER_DAY=1440;
export const PUBLIC_COUNTER_CRON_DAILY_SAMPLE_MAX=720;
interface Cursor{version:1;slot:number;key:string;attempts:number}
type Setting={key:string;valueJson:string};
export type PublicCounterCronSummary={scanned:number;attempted:number;published:number};
const empty=():PublicCounterCronSummary=>({scanned:0,attempted:0,published:0});
function parseCursor(raw:string):Cursor|null{
 if(raw.length>512)return null;
 try{const c=JSON.parse(raw);return c?.version===1&&Number.isSafeInteger(c.slot)&&c.slot>=0&&typeof c.key==='string'&&c.key.startsWith(COUNTER_AUTO_QUEUE_PREFIX)&&c.key.length<=256&&c.key<UPPER&&Number.isSafeInteger(c.attempts)&&c.attempts>=0&&c.attempts<=PUBLIC_COUNTER_CRON_DAILY_SAMPLE_MAX?c:null}catch{return null}
}
async function scan(env:Env,key:string,limit=PUBLIC_COUNTER_CRON_SCAN_LIMIT,upper:string|null=null):Promise<Setting[]>{
 const {results}=await env.DB.prepare(upper===null?'SELECT key,value_json AS valueJson FROM site_settings WHERE key>? AND key<? ORDER BY key LIMIT ?':'SELECT key,value_json AS valueJson FROM site_settings WHERE key>? AND key<=? ORDER BY key LIMIT ?')
  .bind(key,upper??UPPER,limit).all<Setting>();
 return results.length<=limit?results:[];
}
function validQueueMarker(row:Setting,siteId:string):boolean{
 if(typeof row.valueJson!=='string'||row.valueJson.length>256)return false;
 try{const parsed=JSON.parse(row.valueJson);return parsed?.version===1&&parsed.siteId===siteId&&Object.keys(parsed).length===2}catch{return false}
}
async function acquireSlot(env:Env,expected:string|null,cursor:Cursor):Promise<boolean>{
 const result=await env.DB.batch<{key:string}>([env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at)
  SELECT ?,?,CURRENT_TIMESTAMP WHERE (SELECT value_json FROM site_settings WHERE key=? LIMIT 1) IS ?
  ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP RETURNING key`)
  .bind(PUBLIC_COUNTER_CRON_STATE_KEY,JSON.stringify(cursor),PUBLIC_COUNTER_CRON_STATE_KEY,expected)]);
 return result.length===1&&result[0].success&&result[0].results?.length===1&&result[0].results[0].key===PUBLIC_COUNTER_CRON_STATE_KEY;
}
async function writeRecord(env:Env,siteId:string,fence:{sql:string;args:string[]},expected:string,record:CounterRecord):Promise<boolean>{
 const result=await env.DB.batch<{key:string}>([counterRecordWrite(env,siteId,fence,expected,record)]);
 return result.length===1&&result[0].success&&result[0].results?.length===1&&result[0].results[0].key===COUNTER_SETTINGS_PREFIX+siteId;
}

/** Existing one-minute cron only; flag absent/off = zero SQL/provider work.
 * One persisted slot, at most four indexed namespace records, at most one
 * tenant sample (one validation + at most two selected provider GETs). Missed
 * slots are NOT caught up. A round-robin key cursor prevents later tenants
 * inheriting the first tenant's budget or being starved by fixed ordering.
 * Any backlog/temporary failure merely expires the historical public sample.
 */
export async function runPublicTwitchCounterRefresh(env:Env,scheduledTime:number,reader:CounterReader=publicCounterReader,clock:()=>number=Date.now):Promise<PublicCounterCronSummary>{
 const summary=empty(),now=clock();
 if(!automaticCounterRefreshReady(env)||!Number.isSafeInteger(scheduledTime)||scheduledTime<0||!Number.isSafeInteger(now)||scheduledTime>now||Math.floor(now/MINUTE)!==Math.floor(scheduledTime/MINUTE))return summary;
 const slot=Math.floor(scheduledTime/MINUTE);
 const previous=await env.DB.prepare('SELECT value_json AS valueJson FROM site_settings WHERE key=? LIMIT 1').bind(PUBLIC_COUNTER_CRON_STATE_KEY).first<{valueJson:string}>();
 const prior=previous?parseCursor(previous.valueJson):null;
 // A corrupt coordination record cannot be silently reset, and stale or
 // duplicated controller deliveries cannot start another provider task.
 if(previous&&!prior||prior&&prior.slot>=slot)return summary;
 const attempts=prior&&Math.floor(prior.slot/MINUTES_PER_DAY)===Math.floor(slot/MINUTES_PER_DAY)?prior.attempts:0;
 if(attempts>=PUBLIC_COUNTER_CRON_DAILY_SAMPLE_MAX)return summary;
 let rows=await scan(env,prior?.key??COUNTER_AUTO_QUEUE_PREFIX);
 if(rows.length<PUBLIC_COUNTER_CRON_SCAN_LIMIT&&prior){
  rows=rows.concat(await scan(env,COUNTER_AUTO_QUEUE_PREFIX,PUBLIC_COUNTER_CRON_SCAN_LIMIT-rows.length,prior.key));
 }
 summary.scanned=rows.length;if(!rows.length)return summary;
 let candidate:{row:Setting;siteId:string;record:CounterRecord;queueKey:string}|null=null;
 for(const row of rows){
  if(typeof row.key!=='string'||!row.key.startsWith(COUNTER_AUTO_QUEUE_PREFIX)||row.key.length>256)continue;
  const siteId=row.key.slice(COUNTER_AUTO_QUEUE_PREFIX.length);
  if(!isSiteId(siteId)||!automaticCounterRefreshReady(env,siteId)||!validQueueMarker(row,siteId))continue;
  const key=counterSettingsKey(siteId),current=await env.DB.prepare('SELECT value_json AS valueJson FROM site_settings WHERE key=? LIMIT 1').bind(key).first<{valueJson:string}>();
  const record=parseCounterRecord(current?.valueJson,siteId);
  if(record&&current&&counterAutomaticDue(record,now)){candidate={row:{key,valueJson:current.valueJson},siteId,record,queueKey:row.key};break;}
 }
 // Store through exactly the selected row, not all scanned rows: another
 // eligible record later in this page gets the next minute, not skipped.
 // If we scanned the complete small queue and nobody is due, do not
 // consume a write or a slot. An at-cap page advances the bounded cursor.
 if(!candidate&&rows.length<PUBLIC_COUNTER_CRON_SCAN_LIMIT)return summary;
 const nextKey=candidate?.queueKey??rows[rows.length-1].key,cursor={version:1 as const,slot,key:nextKey,attempts:attempts+(candidate?1:0)};
 if(!parseCursor(JSON.stringify(cursor)))return summary;
 if(Math.floor(clock()/MINUTE)!==slot||!await acquireSlot(env,previous?.valueJson??null,cursor))return summary;
 if(!candidate)return summary;
 const {row,siteId,record}=candidate,consent=record.automatic;
 if(!consent)return summary;
 const actor=counterAutomaticConsentFence(siteId,consent);
 const grant=await env.DB.prepare(`SELECT ${COUNTER_GRANT_COLUMNS} FROM sites s ${COUNTER_GRANT_JOIN}
   JOIN site_settings t ON t.key=? AND t.value_json=? WHERE s.id=? AND s.status='active' AND ${actor.sql} LIMIT 1`)
  .bind(row.key,row.valueJson,siteId,...actor.args).first<CounterGrant>();
 const attemptedAt=clock();
 if(Math.floor(attemptedAt/MINUTE)!==slot||!sameCounterGrant(record.grant,grant)||!validCounterGrant(grant,record.selection,attemptedAt))return summary;
 const fence=combineCounterFences(actor,counterGrantFence(siteId,grant));
 // The exact setting CAS and current consent/grant predicates apply inside
 // the mutation (not merely the earlier candidate discovery).
 const mark:CounterRecord={version:1,siteId,revision:crypto.randomUUID(),selection:record.selection,attemptedAt,state:'pending',grant:counterIdentity(grant),automatic:consent};
 if(!await writeRecord(env,siteId,fence,row.valueJson,mark))return summary;
 const raw=JSON.stringify(mark),credential=await counterCredential(env,siteId,grant,fence,raw);
 if(!credential||Math.floor(clock()/MINUTE)!==slot)return summary;
 summary.attempted=1;
 // Only the pre-authorized selected aggregate reads, never provider writes,
 // visitor triggers, token refresh, or unrelated metrics. Failed attempts
 // leave a data-less tombstone and are limited by the scheduled backoff.
 const sample=await reader.sample(env,grant,credential,record.selection);
 if(!sample)return summary;
 const sampled:CounterRecord={...mark,state:'sample',grant:counterIdentity(grant),observedAt:sample.observedAt,validUntil:sample.validUntil,totals:sample.totals};
 if(!parseCounterRecord(JSON.stringify(sampled),siteId)||sample.validUntil<=clock())return summary;
 if(await writeRecord(env,siteId,fence,raw,sampled))summary.published=1;
 return summary;
}
