import type {Env} from "../types/env";
import type {ManagedCommunityFlags} from "./twitch-managed-bot-community-capability";
type MaintenanceEnv=Env&ManagedCommunityFlags;
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {retentionMs,roundLimit} from "./community-participation";

type Row={connectionId:string;generation:string;channelId:string;grantExpiresAt:string;roundId:string;title:string;openedAtMs:number;deadlineAtMs:number|null;entriesJson:string;historyJson:string};
const keys=["connectionId","generation","channelId","grantExpiresAt","roundId","title","openedAtMs","deadlineAtMs","entriesJson","historyJson"] as const satisfies readonly (keyof Row)[];
type Entry=[id:string,login:string,status:"waiting"|"called"|"left",joinedAt:number,eventAt:number];
type HistoryEntry=[action:"remove"|"clear",count:number,appliedAt:number];
const uid=(s:unknown):s is string=>typeof s==="string"&&/^[1-9]\d{0,31}$/u.test(s);
const rid=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,80}$/u.test(s);
const time=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const hex=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/u.test(s);
const hashText=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const hash=(v:unknown)=>hashText(JSON.stringify(v));
const schemaProfile=[
 ["trigger","community_queue_maintenance_apply","5271fa3a8e503a6605590b7dce32188702c57f138bdf7b73b2a7ae2f44d9d90c"],
 ["table","community_queue_maintenance_audit","0983f1df7c1468a4e9c8b4ea038f4e1fa8558d66b083c6853274c84012c4d3bc"],
 ["trigger","community_queue_maintenance_immutable_delete","591622b6f9b3c20ba3426cba0c213548627dc60706c8164cb4706dcb8d0494d9"],
 ["trigger","community_queue_maintenance_immutable_update","769c59fa8a93e49d936202a4db179a9502dbe733db8709ee91bfc8fd91d79318"],
 ["index","community_queue_maintenance_round","ddede556ecbc02aaeb02e0e5492cb65a7d1b3e8cf725d99741edfd201affe565"]
] as const;
type SchemaRow={type:string;name:string;sql:string};
async function exactSchema(env:MaintenanceEnv){
 const r=await env.DB.prepare("SELECT type,name,sql FROM sqlite_master WHERE name IN (?,?,?,?,?) ORDER BY name").bind(...schemaProfile.map(x=>x[1])).all<SchemaRow>();
 if(r.results.length!==schemaProfile.length)throw Error("queue_maintenance_schema");
 for(let i=0;i<schemaProfile.length;i++){const row=r.results[i],p=schemaProfile[i];if(row.type!==p[0]||row.name!==p[1]||typeof row.sql!=="string"||await hashText(row.sql.trim().replace(/\s+/gu," ").replace(" IF NOT EXISTS",""))!==p[2])throw Error("queue_maintenance_schema");}
 return r.results;
}
const ready=(env:MaintenanceEnv,site:string)=>managedTenantRuntimeAllowed(env,site)&&env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&env.COMMUNITY_PARTICIPATION_ENABLED==="enabled"&&env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&env.TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY==="enabled";
function view(env:MaintenanceEnv,site:string,actor:ManagedLifecycleActor,now:number){
 const fence=managedLifecycleRequestFence(env,site,actor,now);
 return {sql:`SELECT t.id AS connectionId,g.generation AS generation,t.broadcaster_id AS channelId,t.access_token_expires_at AS grantExpiresAt,
 r.id AS roundId,r.title,r.opened_at AS openedAtMs,r.deadline_at AS deadlineAtMs,
 (SELECT json_group_array(json_array(e.participant_id,e.login,e.status,e.joined_at,e.event_at)) FROM
   (SELECT participant_id,login,status,joined_at,event_at FROM community_entries WHERE round_id=r.id ORDER BY joined_at,participant_id LIMIT 501) e) AS entriesJson,
 (SELECT json_group_array(json_array(a.action,a.expected_count,a.applied_at)) FROM
   (SELECT action,expected_count,applied_at FROM community_queue_maintenance_audit WHERE site_id=r.site_id AND round_id=r.id ORDER BY applied_at DESC,rowid DESC LIMIT 10) a) AS historyJson
 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN community_rounds r ON r.site_id=t.site_id AND r.kind='game' AND r.rehearsal=0 AND r.status='open'
 WHERE t.site_id=? AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>? AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND r.opened_at>=? AND r.opened_at<=? AND (r.deadline_at IS NULL OR r.deadline_at>?) AND (${fence.sql})
 LIMIT 1`,args:[site,Math.ceil(now/1000),now-retentionMs,now,now,...fence.values]};
}
function parse(row:Row,now:number):Entry[]|null{
 if(!uid(row.channelId)||!rid(row.roundId)||typeof row.generation!=="string"||!/^[a-f0-9]{32}$/u.test(row.generation)||typeof row.connectionId!=="string"||! /^[A-Za-z0-9_-]{1,128}$/u.test(row.connectionId)||!Number.isFinite(Date.parse(row.grantExpiresAt))||Date.parse(row.grantExpiresAt)<=now||
 typeof row.title!=="string"||!row.title.length||row.title.length>100||/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(row.title)||!time(row.openedAtMs)||row.openedAtMs>now||row.openedAtMs<now-retentionMs||row.deadlineAtMs!==null&&(!time(row.deadlineAtMs)||row.deadlineAtMs<=now)||typeof row.entriesJson!=="string"||row.entriesJson.length>80000)return null;
 try{const a:unknown=JSON.parse(row.entriesJson);if(!Array.isArray(a)||a.length>roundLimit||!a.every(x=>Array.isArray(x)&&x.length===5&&uid(x[0])&&typeof x[1]==="string"&&/^[A-Za-z0-9_]{1,25}$/u.test(x[1])&&["waiting","called","left"].includes(x[2])&&time(x[3])&&time(x[4])&&x[3]<=x[4]&&x[4]<=now)||new Set(a.map(x=>x[0])).size!==a.length)return null;return a as Entry[];}catch{return null;}
}
async function current(env:MaintenanceEnv,site:string,actor:ManagedLifecycleActor,now:number){
 // Missing reviewed schema is unavailable; never expose or mutate partial data.
 const schema=await exactSchema(env);
 const q=view(env,site,actor,now),row=await env.DB.prepare(q.sql).bind(...q.args).first<Row>();
 if(!row)return null;const entries=parse(row,now);if(!entries)throw Error("queue_projection");
 const binding=await hash([site,actor.userId,actor.sessionHash,actor.host?.origin,...keys.map(k=>row[k])]);
 const selected=await Promise.all(entries.filter(e=>e[2]==="waiting").map(async e=>({entry:e,key:await hash([binding,e[0],e[3],e[4]])})));
 let history:unknown;try{history=JSON.parse(row.historyJson);}catch{throw Error("queue_maintenance_history");}
 if(!Array.isArray(history)||history.length>10||!history.every(x=>Array.isArray(x)&&x.length===3&&["remove","clear"].includes(x[0])&&Number.isSafeInteger(x[1])&&x[1]>=1&&x[1]<=roundLimit&&time(x[2])&&x[2]<=now))throw Error("queue_maintenance_history");
 return {row,entries,binding,selected,schema,history:history as HistoryEntry[]};
}
export async function readManagedQueueMaintenance(env:MaintenanceEnv,site:string,actor:ManagedLifecycleActor,now=Date.now()){
 const result=(code:string,target:unknown=null)=>({source:"stored_queue_maintenance",providerVerified:false,code,target});
 if(!ready(env,site))return result("disabled");if(!actor.host||!time(now))return result("unavailable");
 try{const c=await current(env,site,actor,now);if(!c)return result("no_owned_open_queue");
 return result("queue_found",{channelId:c.row.channelId,roundId:c.row.roundId,title:c.row.title,bindingVersion:c.binding,waiting:c.selected.map((s,i)=>({key:s.key,login:s.entry[1],position:i+1})),calledCount:c.entries.filter(e=>e[2]==="called").length,leftCount:c.entries.filter(e=>e[2]==="left").length,history:c.history.map(([action,count,appliedAt])=>({action,count,appliedAt}))});
 }catch{return result("unavailable");}
}
type Selection={action:"remove"|"clear";confirmed:true;channelId:string;roundId:string;bindingVersion:string;entryKey:string|null};
function selection(v:unknown):v is Selection{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const x=v as Record<string,unknown>;return Object.keys(x).sort().join(",")==="action,bindingVersion,channelId,confirmed,entryKey,roundId"&&x.confirmed===true&&uid(x.channelId)&&rid(x.roundId)&&hex(x.bindingVersion)&&(x.action==="remove"&&hex(x.entryKey)||x.action==="clear"&&x.entryKey===null);
}
export async function mutateManagedQueueMaintenance(env:MaintenanceEnv,site:string,actor:ManagedLifecycleActor,payload:unknown){
 const fail=(code:string)=>({ok:false as const,code});
 if(!selection(payload))return fail("INVALID_QUEUE_MAINTENANCE");
 if(!ready(env,site))return fail("QUEUE_MAINTENANCE_DISABLED");
 const now=Date.now();if(!actor.host||!time(now))return fail("QUEUE_MAINTENANCE_CONFLICT");
 try{const c=await current(env,site,actor,now);if(!c||c.row.channelId!==payload.channelId||c.row.roundId!==payload.roundId||c.binding!==payload.bindingVersion)return fail("QUEUE_MAINTENANCE_CONFLICT");
 const target=payload.action==="remove"?c.selected.find(s=>s.key===payload.entryKey):null;
 if(payload.action==="remove"&&!target||!c.selected.length)return fail("QUEUE_MAINTENANCE_CONFLICT");
 const commit=Date.now();if(!time(commit)||commit<now||c.row.deadlineAtMs!==null&&c.row.deadlineAtMs<=commit||!ready(env,site))return fail("QUEUE_MAINTENANCE_CONFLICT");
 const q=view(env,site,actor,commit),count=payload.action==="remove"?1:c.selected.length,actionId=crypto.randomUUID();
 // The final exact snapshot and current authorization are checked in the
 // same INSERT as the trigger-owned canonical mutation and immutable audit.
 const r=await env.DB.prepare(`INSERT INTO community_queue_maintenance_audit(action_id,site_id,round_id,actor_id,action,target_participant_id,expected_count,snapshot_hash,applied_at)
 SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM (${q.sql}) q WHERE ${keys.map(k=>"q."+k+" IS ?").join(" AND ")}) AND ${c.schema.map(()=>"EXISTS(SELECT 1 FROM sqlite_master WHERE type=? AND name=? AND sql=?)").join(" AND ")} RETURNING expected_count`)
 .bind(actionId,site,c.row.roundId,actor.userId,payload.action,target?.entry[0]??null,count,c.binding,commit,...q.args,...keys.map(k=>c.row[k]),...c.schema.flatMap(x=>[x.type,x.name,x.sql])).first<{expected_count:number}>();
 return r?.expected_count===count?{ok:true as const,action:payload.action,removedCount:count}:fail("QUEUE_MAINTENANCE_CONFLICT");
 }catch{return fail("QUEUE_MAINTENANCE_UNAVAILABLE");}
}
