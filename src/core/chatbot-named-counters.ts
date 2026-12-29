/** BR-04: integer named counter administration only. Signed chat/graph
 * mutations are not admitted by this capability and need their own receipts. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {isSiteId} from "./site-context";
const ID=/^[a-z][a-z0-9_-]{0,39}$/u;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const MAX=1_000_000_000,REVISION_MAX=2_147_483_647;
const OBJECTS=["chatbot_named_counter_history","chatbot_named_counter_quota","chatbot_named_counter_history_guard","chatbot_named_counter_history_no_update","chatbot_named_counter_history_retention"];
type Op="create"|"set"|"add"|"sub"|"reset"|"archive"|"restore";
export type NamedCounterMutation={operation:Op;counterId:string;expectedRevision:number;requestId:string;value?:number};
export type NamedCounterRow={counterId:string;revision:number;value:number;archived:boolean;updatedAtMs:number};
type NamedCounterLog=NamedCounterRow&{operation:Op;previousValue:number|null;argument:number|null};
type Result={code:"ok";sampledAt:number;counters:NamedCounterRow[];history?:NamedCounterLog[]}|{code:"ok";counter:NamedCounterRow}|{code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export const validNamedCounterId=(v:unknown):v is string=>typeof v==="string"&&ID.test(v)&&!["constructor","prototype","__proto__"].includes(v);
export function validNamedCounterMutation(x:unknown):x is NamedCounterMutation{
 if(!x||typeof x!=="object"||Array.isArray(x))return false;
 const a=x as NamedCounterMutation,keys=Object.keys(a),withValue=["create","set","add","sub"].includes(a.operation);
 if(!["create","set","add","sub","reset","archive","restore"].includes(a.operation)||!validNamedCounterId(a.counterId)||typeof a.requestId!=="string"||!UUID.test(a.requestId)||!integer(a.expectedRevision,a.operation==="create"?0:1,a.operation==="create"?0:REVISION_MAX-1))return false;
 if(keys.length!==(withValue?5:4)||!keys.every(k=>["operation","counterId","expectedRevision","requestId",...(withValue?["value"]:[])].includes(k)))return false;
 return withValue?integer(a.value,a.operation==="add"||a.operation==="sub"?1:-MAX,a.operation==="add"||a.operation==="sub"?1_000_000:MAX):a.value===undefined;
}
export function namedCounterCapability(env:Pick<Env,"TWITCH_MANAGED_BOT_NAMED_COUNTER_READY"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY">,siteId:string):boolean{
 return isSiteId(siteId)&&managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY==="enabled";
}
async function schemaReady(env:Env):Promise<boolean>{
 try{const r=await env.DB.prepare("SELECT name FROM sqlite_master WHERE name IN (?,?,?,?,?)").bind(...OBJECTS).all<{name:string}>();return r.results.length===OBJECTS.length&&OBJECTS.every(name=>r.results.some(row=>row.name===name));}catch{return false;}
}
const project=(r:{counter_id:string;revision:number;value:number;archived:number;occurred_at_ms:number}):NamedCounterRow=>({counterId:r.counter_id,revision:r.revision,value:r.value,archived:r.archived===1,updatedAtMs:r.occurred_at_ms});
type RawRow={counter_id:string;revision:number;value:number;archived:number;occurred_at_ms:number;operation:Op;previous_value:number|null;argument:number|null};
const columns="counter_id,revision,value,archived,occurred_at_ms";
function storedRow(r:RawRow,now:number){return validNamedCounterId(r.counter_id)&&integer(r.revision,1,REVISION_MAX)&&integer(r.value,-MAX,MAX)&&(r.archived===0||r.archived===1)&&integer(r.occurred_at_ms,0,now);}
function storedLog(r:RawRow,now:number){
 if(!storedRow(r,now))return false;
 const p=r.previous_value,a=r.argument;
 if(r.operation==="create")return r.revision===1&&p===null&&integer(a,-MAX,MAX)&&r.value===a&&r.archived===0;
 if(r.revision<=1||!integer(p,-MAX,MAX))return false;
 switch(r.operation){
 case "set":return integer(a,-MAX,MAX)&&r.value===a&&r.archived===0;
 case "add":return integer(a,1,1_000_000)&&r.value===p+a&&r.archived===0;
 case "sub":return integer(a,1,1_000_000)&&r.value===p-a&&r.archived===0;
 case "reset":return a===null&&r.value===0&&r.archived===0;
 case "archive":return a===null&&r.value===p&&r.archived===1;
 case "restore":return a===null&&r.value===p&&r.archived===0;
 default:return false;
 }
}
const sameHead=(a:RawRow,b:RawRow)=>a.counter_id===b.counter_id&&a.revision===b.revision&&a.value===b.value&&a.archived===b.archived&&a.occurred_at_ms===b.occurred_at_ms;
function storedHistory(rows:RawRow[],head:RawRow|undefined,counterId:string,now:number){
 if(!head)return rows.length===0;
 if(rows.length!==Math.min(head.revision,100)||!sameHead(rows[0],head))return false;
 return rows.every((r,i)=>{
  if(r.counter_id!==counterId||!storedLog(r,now))return false;
  const older=rows[i+1];return !older||(r.revision===older.revision+1&&r.previous_value===older.value&&r.occurred_at_ms>=older.occurred_at_ms&&older.archived===(r.operation==="restore"?1:0));
 });
}

export async function readNamedCounters(env:Env,siteId:string,actor:ManagedLifecycleActor,counterId?:string,now=Date.now()):Promise<Result>{
 if(!namedCounterCapability(env,siteId))return {code:"disabled"};
 if(counterId!==undefined&&!validNamedCounterId(counterId)||!integer(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{
  if(!await schemaReady(env))return {code:"schema_unavailable"};
  const fence=managedLifecycleRequestFence(env,siteId,actor,now);
  const a=await env.DB.prepare(`WITH latest AS MATERIALIZED(SELECT counter_id,max(revision) AS revision FROM chatbot_named_counter_history WHERE site_id=? GROUP BY counter_id ORDER BY counter_id LIMIT 51)
    SELECT h.counter_id,h.revision,h.value,h.archived,h.occurred_at_ms FROM latest l JOIN chatbot_named_counter_history h
    ON h.site_id=? AND h.counter_id=l.counter_id AND h.revision=l.revision WHERE ${fence.sql} ORDER BY h.counter_id LIMIT 51`).bind(siteId,siteId,...fence.values).all<RawRow>();
  if(a.results.length>50||a.results.some((r,i)=>!storedRow(r,now)||i>0&&a.results[i-1].counter_id>=r.counter_id))return {code:"storage_unavailable"};
  let history:NamedCounterLog[]|undefined;
  if(counterId!==undefined){const b=await env.DB.prepare(`SELECT ${columns},operation,previous_value,argument FROM chatbot_named_counter_history WHERE site_id=? AND counter_id=? AND ${fence.sql} ORDER BY revision DESC LIMIT 101`).bind(siteId,counterId,...fence.values).all<RawRow>();if(b.results.length>100||!storedHistory(b.results,a.results.find(r=>r.counter_id===counterId),counterId,now))return {code:"storage_unavailable"};history=b.results.map(r=>({...project(r),operation:r.operation,previousValue:r.previous_value,argument:r.argument}));}
  return {code:"ok",sampledAt:now,counters:a.results.map(project),...(history===undefined?{}:{history})};
 }catch{return {code:"storage_unavailable"};}
}
async function quotaAvailable(env:Env,siteId:string,actor:ManagedLifecycleActor,now:number):Promise<boolean|null>{
 const fence=managedLifecycleRequestFence(env,siteId,actor,now),day=Math.floor(now/86400000),minute=Math.floor(now/60000),scope="site:"+siteId;
 const r=await env.DB.prepare(`SELECT (
 COALESCE((SELECT used FROM chatbot_named_counter_quota WHERE scope_id=? AND bucket_kind='minute' AND bucket=?),0)<20
 AND COALESCE((SELECT used FROM chatbot_named_counter_quota WHERE scope_id=? AND bucket_kind='day' AND bucket=?),0)<200
 AND COALESCE((SELECT used FROM chatbot_named_counter_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=?),0)<5000
 ) AS allowed WHERE ${fence.sql}`).bind(scope,minute,scope,day,day,...fence.values).first<{allowed:number}>();
 return r?r.allowed===1:null;
}
/** One statement: current grant, expected revision, exact caller intent and
 * SQLite history trigger commit together. Concurrency cannot lose updates;
 * no speculative retry or automatic reapplication of a request. */
export async function mutateNamedCounter(env:Env,siteId:string,actor:ManagedLifecycleActor,a:NamedCounterMutation,now=Date.now()):Promise<Result>{
 if(!namedCounterCapability(env,siteId))return {code:"disabled"};
 if(!actor||!validNamedCounterMutation(a)||!integer(now,0,Number.MAX_SAFE_INTEGER)||typeof actor.userId!=="string"||actor.userId.length<1||actor.userId.length>128)return {code:"invalid"};
 try{
  if(!await schemaReady(env))return {code:"schema_unavailable"};
  const available=await quotaAvailable(env,siteId,actor,now);if(available===null)return {code:"authorization_changed"};if(!available)return {code:"limit_reached"};
  const fence=managedLifecycleRequestFence(env,siteId,actor,now);
  // No fallback or missing-actor path: the caller must supply a verified actor.
  const fields="site_id,counter_id,revision,request_id,actor_id,operation,argument,previous_value,value,archived,occurred_at_ms";
  let row:RawRow|null;
  if(a.operation==="create"){
   row=await env.DB.prepare(`INSERT INTO chatbot_named_counter_history(${fields})
    SELECT ?,?,1,?,?, 'create',?,NULL,?,0,? WHERE ${fence.sql}
    AND NOT EXISTS(SELECT 1 FROM chatbot_named_counter_history WHERE site_id=? AND counter_id=?)
    AND (SELECT count(DISTINCT counter_id) FROM chatbot_named_counter_history WHERE site_id=?)<50
    ON CONFLICT DO NOTHING RETURNING ${columns}`).bind(siteId,a.counterId,a.requestId,actor.userId,a.value,a.value,now,...fence.values,siteId,a.counterId,siteId).first<RawRow>();
  }else{
   const next=a.operation==="set"?"?":a.operation==="add"?"h.value+?":a.operation==="sub"?"h.value-?":a.operation==="reset"?"0":"h.value";
   const valueArgs=["set","add","sub"].includes(a.operation)?[a.value]:[];
   const archived=a.operation==="archive"?1:0;
   row=await env.DB.prepare(`WITH current AS MATERIALIZED(SELECT h.* FROM chatbot_named_counter_history h WHERE h.site_id=? AND h.counter_id=? AND h.revision=(SELECT max(x.revision) FROM chatbot_named_counter_history x WHERE x.site_id=h.site_id AND x.counter_id=h.counter_id))
    INSERT INTO chatbot_named_counter_history(${fields})
    SELECT h.site_id,h.counter_id,h.revision+1,?,?,?,?,h.value,${next},?,? FROM current h
    WHERE h.revision=? AND h.archived=? AND h.occurred_at_ms<=? AND (${next}) BETWEEN -1000000000 AND 1000000000 AND ${fence.sql}
    ON CONFLICT DO NOTHING RETURNING ${columns}`).bind(siteId,a.counterId,a.requestId,actor.userId,a.operation,a.value??null,...valueArgs,archived,now,a.expectedRevision,a.operation==="restore"?1:0,now,...valueArgs,...fence.values).first<RawRow>();
  }
  return row?{code:"ok",counter:project(row)}:{code:"conflict"};
 }catch{try{if(await quotaAvailable(env,siteId,actor,now)===false)return {code:"limit_reached"};}catch{}return {code:"storage_unavailable"};}
}
