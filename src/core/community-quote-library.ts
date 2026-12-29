/** Creator-authored literal quote catalog. No chat actions, arbitrary code,
 * provider reads, external storage or command activation in this capability. */
import type {Env} from "../types/env";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {managedLifecycleRequestFence,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {isSiteId} from "./site-context";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const CONTROL=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}]/u;
const REV_MAX=2147483647;
export const QUOTE_MAX=100;
export const QUOTE_TOMBSTONE_MAX=1000;
const OBJECTS=["community_quote_library","community_quote_quota","community_quote_create_guard","community_quote_update_guard","community_quote_insert_quota","community_quote_update_quota"];
type Op="create"|"update"|"archive"|"restore"|"delete";
export type QuoteMutation={operation:Op;quoteId:string;expectedRevision:number;requestId:string;text?:string};
export type QuoteRow={quoteId:string;revision:number;text:string|null;state:"active"|"archived"|"deleted";updatedAtMs:number};
type QuoteSampleRow=QuoteRow&{createdAtMs:number};
type Result={code:"ok";sampledAt:number;quotes:QuoteSampleRow[]}|{code:"ok";quote:QuoteRow}|{code:"disabled"|"schema_unavailable"|"conflict"|"invalid"|"authorization_changed"|"storage_unavailable"|"limit_reached"};
const int=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export const validQuoteId=(v:unknown):v is string=>typeof v==="string"&&UUID.test(v);
export function validQuoteText(v:unknown):v is string{
 return typeof v==="string"&&v.length<=240&&[...v].length>=1&&[...v].length<=120&&v===v.trim().normalize("NFC")&&!CONTROL.test(v)&&!v.startsWith("/")&&!v.includes("{{")&&!v.includes("}}");
}
export function validQuoteMutation(v:unknown):v is QuoteMutation{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const a=v as QuoteMutation,keys=Object.keys(v),hasText=a.operation==="create"||a.operation==="update";
 return ["create","update","archive","restore","delete"].includes(a.operation)&&validQuoteId(a.quoteId)&&validQuoteId(a.requestId)&&int(a.expectedRevision,a.operation==="create"?0:1,a.operation==="create"?0:REV_MAX-1)&&
 keys.length===(hasText?5:4)&&keys.every(k=>["operation","quoteId","expectedRevision","requestId",...(hasText?["text"]:[])].includes(k))&&(hasText?validQuoteText(a.text):a.text===undefined);
}
export type QuoteCapabilityEnv=Pick<Env,"CREATOR_QUOTE_LIBRARY_READY"|"SITE_MEMBERSHIP_ENFORCEMENT"|"SITE_SCOPED_SETTINGS_ENABLED"|"SITE_TENANT_ADMIN_ENABLED"|"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY">;
export function quoteLibraryCapability(env:QuoteCapabilityEnv,siteId:string):boolean{return isSiteId(siteId)&&managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled"&&env.CREATOR_QUOTE_LIBRARY_READY==="enabled";}
async function schemaReady(env:Env):Promise<boolean>{try{const r=await env.DB.prepare("SELECT name FROM sqlite_master WHERE name IN (?,?,?,?,?,?)").bind(...OBJECTS).all<{name:string}>();return r.results.length===OBJECTS.length&&OBJECTS.every(n=>r.results.some(x=>x.name===n));}catch{return false;}}
const columns="quote_id,revision,quote_text,state,updated_at_ms";
type Raw={quote_id:string;revision:number;quote_text:string|null;state:QuoteRow["state"];updated_at_ms:number};
const project=(r:Raw):QuoteRow=>({quoteId:r.quote_id,revision:r.revision,text:r.quote_text,state:r.state,updatedAtMs:r.updated_at_ms});
function validRow(r:Raw):boolean{return validQuoteId(r.quote_id)&&int(r.revision,1,REV_MAX)&&int(r.updated_at_ms,0,Number.MAX_SAFE_INTEGER)&&((r.state==="deleted"&&r.quote_text===null)||(["active","archived"].includes(r.state)&&validQuoteText(r.quote_text)));}
export async function readQuoteLibrary(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Result>{
 if(!quoteLibraryCapability(env,siteId))return {code:"disabled"};
 if(!actor||!actor.userId||!actor.sessionHash)return {code:"authorization_changed"};
 if(!int(now,0,Number.MAX_SAFE_INTEGER))return {code:"invalid"};
 try{if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};const f=managedLifecycleRequestFence(env,siteId,actor,now);
 const result=await env.DB.prepare(`SELECT ${columns},created_at_ms FROM community_quote_library WHERE site_id=? AND state<>'deleted' AND ${f.sql} ORDER BY created_at_ms,quote_id LIMIT 101`).bind(siteId,...f.values).all<Raw&{created_at_ms:number}>();
 const rows=result.results;
 if(rows.length>QUOTE_MAX||new Set(rows.map(r=>r.quote_id)).size!==rows.length||!rows.every((r,i)=>{const prev=rows[i-1];return validRow(r)&&r.state!=="deleted"&&int(r.created_at_ms,0,r.updated_at_ms)&&r.updated_at_ms<=now&&(r.revision!==1||r.state==="active"&&r.created_at_ms===r.updated_at_ms)&&(!prev||prev.created_at_ms<r.created_at_ms||prev.created_at_ms===r.created_at_ms&&prev.quote_id<r.quote_id);}))return {code:"storage_unavailable"};
 return {code:"ok",sampledAt:now,quotes:rows.map(r=>({...project(r),createdAtMs:r.created_at_ms}))};
 }catch{return {code:"storage_unavailable"};}
}
async function available(env:Env,siteId:string,actor:ManagedLifecycleActor,now:number):Promise<boolean|null>{
 const f=managedLifecycleRequestFence(env,siteId,actor,now),s="site:"+siteId,m=Math.floor(now/60000),d=Math.floor(now/86400000);
 const r=await env.DB.prepare(`SELECT (COALESCE((SELECT used FROM community_quote_quota WHERE scope_id=? AND bucket_kind='minute' AND bucket=?),0)<20 AND COALESCE((SELECT used FROM community_quote_quota WHERE scope_id=? AND bucket_kind='day' AND bucket=?),0)<200 AND COALESCE((SELECT used FROM community_quote_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=?),0)<5000) AS allowed WHERE ${f.sql}`).bind(s,m,s,d,d,...f.values).first<{allowed:number}>();return r?r.allowed===1:null;
}
export async function mutateQuoteLibrary(env:Env,siteId:string,actor:ManagedLifecycleActor,a:QuoteMutation,now=Date.now()):Promise<Result>{
 if(!quoteLibraryCapability(env,siteId))return {code:"disabled"};
 if(!actor||!validQuoteMutation(a)||!int(now,0,Number.MAX_SAFE_INTEGER)||typeof actor.userId!=="string"||actor.userId.length<1||actor.userId.length>128)return {code:"invalid"};
 try{if(!await schemaReady(env))return {code:"schema_unavailable"};const can=await available(env,siteId,actor,now);if(can===null)return {code:"authorization_changed"};if(!can)return {code:"limit_reached"};const f=managedLifecycleRequestFence(env,siteId,actor,now);
 let row:Raw|null;
 if(a.operation==="create"){
  row=await env.DB.prepare(`INSERT INTO community_quote_library(site_id,quote_id,revision,quote_text,state,last_request_id,actor_id,operation,created_at_ms,updated_at_ms) SELECT ?,?,1,?,'active',?,?,'create',?,? WHERE ${f.sql} AND NOT EXISTS(SELECT 1 FROM community_quote_library WHERE site_id=? AND quote_id=?) AND (SELECT count(*) FROM community_quote_library WHERE site_id=? AND state<>'deleted')<100 AND (SELECT count(*) FROM community_quote_library WHERE site_id=?)<1000 ON CONFLICT DO NOTHING RETURNING ${columns}`).bind(siteId,a.quoteId,a.text,a.requestId,actor.userId,now,now,...f.values,siteId,a.quoteId,siteId,siteId).first<Raw>();
 }else{
  const state=a.operation==="archive"?"archived":a.operation==="delete"?"deleted":"active",old=a.operation==="restore"?"archived":a.operation==="delete"?null:"active";
  const expr=a.operation==="update"?"?":a.operation==="delete"?"NULL":"quote_text";
  row=await env.DB.prepare(`UPDATE community_quote_library SET revision=revision+1,quote_text=${expr},state=?,last_request_id=?,actor_id=?,operation=?,updated_at_ms=? WHERE site_id=? AND quote_id=? AND revision=? AND state<>'deleted' AND (? IS NULL OR state=?) AND updated_at_ms<=? AND ${f.sql} ${a.operation==="update"?"AND quote_text<>?":""} RETURNING ${columns}`).bind(...(a.operation==="update"?[a.text]:[]),state,a.requestId,actor.userId,a.operation,now,siteId,a.quoteId,a.expectedRevision,old,old,now,...f.values,...(a.operation==="update"?[a.text]:[])).first<Raw>();
 }
 return row&&validRow(row)?{code:"ok",quote:project(row)}:row?{code:"storage_unavailable"}:{code:"conflict"};
 }catch{try{if(await available(env,siteId,actor,now)===false)return {code:"limit_reached"};}catch{}return {code:"storage_unavailable"};}
}
