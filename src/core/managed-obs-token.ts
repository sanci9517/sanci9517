import type {Env} from "../types/env";
import {createChatbotOverlayToken} from "./chatbot-overlay";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";

export const MANAGED_OBS_TOKEN_TTLS=Object.freeze([3600,86400,604800,2592000] as const);
type Ttl=typeof MANAGED_OBS_TOKEN_TTLS[number];
type Row={hash:string|null;enabled:number|null;expires:number|null;revoked:number|null;authorized:number;schema:number;pending:number};
type State="absent"|"active"|"expired"|"revoked";
type Snapshot=Readonly<{hash:string|null;enabled:number|null;expires:number|null;revoked:number|null;state:State;pending:boolean;context:string}>;
type Mutation={action:"issue"|"rotate"|"revoke";context:string;confirm:true;ttlSeconds?:Ttl};
const TABLES=[
 ["chatbot_overlay_tokens",`CREATE TABLE chatbot_overlay_tokens (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,overlay_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),expires_at_ms INTEGER NOT NULL,revoked_at_ms INTEGER,
 rate_window_start_ms INTEGER NOT NULL DEFAULT 0,rate_count INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(site_id,overlay_id)
)`],
 ["chatbot_overlay_events",`CREATE TABLE chatbot_overlay_events (
 site_id TEXT NOT NULL,overlay_id TEXT NOT NULL,event_id TEXT NOT NULL,kind TEXT NOT NULL,occurred_at_ms INTEGER NOT NULL,expires_at_ms INTEGER NOT NULL,
 PRIMARY KEY(site_id,overlay_id,event_id),FOREIGN KEY(site_id,overlay_id) REFERENCES chatbot_overlay_tokens(site_id,overlay_id) ON DELETE CASCADE
)`]
] as const;
export const MANAGED_OBS_TOKEN_TABLE_SCHEMA=TABLES[0][1];
export const MANAGED_OBS_EVENT_TABLE_SCHEMA=TABLES[1][1];
const schemaSQL="(SELECT count(*) FROM sqlite_master WHERE type='table' AND ((name=? AND sql=?) OR (name=? AND sql=?)))=2 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND tbl_name IN ('chatbot_overlay_tokens','chatbot_overlay_events'))";
const schemaArgs=TABLES.flatMap(row=>[...row]);
const noPending="NOT EXISTS(SELECT 1 FROM chatbot_overlay_events e WHERE e.site_id=? AND e.overlay_id='main' AND e.expires_at_ms>?)";
const int=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const hashText=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,"0")).join("");
export function managedOBSTokenReady(env:Env,siteId:string){return env.TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY==="enabled"&&managedTenantRuntimeAllowed(env,siteId);}
function stateOf(r:Row,now:number):State|null{
 if(r.hash===null)return r.enabled===null&&r.expires===null&&r.revoked===null?"absent":null;
 if(!/^[a-f0-9]{64}$/u.test(r.hash)||![0,1].includes(r.enabled!)||!int(r.expires)||r.revoked!==null&&!int(r.revoked))return null;
 return r.enabled!==1||r.revoked!==null?"revoked":r.expires<=now?"expired":"active";
}
async function rawSnapshot(env:Env,siteId:string,actor:ManagedLifecycleActor,now:number):Promise<Row|null>{
 if(!managedOBSTokenReady(env,siteId)||!actor.host||!int(now))return null;
 const fence=managedLifecycleRequestFence(env,siteId,actor,now);
 return await env.DB.prepare(`SELECT (${fence.sql}) authorized,(${schemaSQL}) schema,
  NOT(${noPending}) pending,t.token_hash hash,t.enabled,t.expires_at_ms expires,t.revoked_at_ms revoked
  FROM (SELECT 1) q LEFT JOIN chatbot_overlay_tokens t ON t.site_id=? AND t.overlay_id='main'`)
  .bind(...fence.values,...schemaArgs,siteId,now,siteId).first<Row>();
}
const exact=(a:Row,b:Row)=>a.hash===b.hash&&a.enabled===b.enabled&&a.expires===b.expires&&a.revoked===b.revoked&&a.pending===b.pending;
async function snapshot(env:Env,siteId:string,actor:ManagedLifecycleActor,now=Date.now()):Promise<Snapshot|null>{
 try{
  const row=await rawSnapshot(env,siteId,actor,now);if(!row||row.authorized!==1||row.schema!==1||![0,1].includes(row.pending))return null;
  const state=stateOf(row,now);if(!state)return null;
  const context=await hashText(JSON.stringify(["obs-main-v1",siteId,actor.host!.origin,actor.userId,actor.sessionHash,row.hash,row.enabled,row.expires,row.revoked,row.pending,state]));
  const reread=await rawSnapshot(env,siteId,actor,Date.now());
  if(!reread||reread.authorized!==1||reread.schema!==1||!exact(row,reread)||stateOf(reread,Date.now())!==state)return null;
  return {hash:row.hash,enabled:row.enabled,expires:row.expires,revoked:row.revoked,state,pending:row.pending===1,context};
 }catch{return null;}
}
export async function readManagedOBSToken(env:Env,siteId:string,actor:ManagedLifecycleActor){
 if(!managedOBSTokenReady(env,siteId))return {code:"disabled"} as const;
 const s=await snapshot(env,siteId,actor);if(!s)return {code:"unavailable"} as const;
 return {code:"ok",state:s.state,context:s.context,expiresAtMs:s.expires,pending:s.pending,canIssue:!s.pending&&s.state!=="active",canRotate:!s.pending&&s.state==="active",canRevoke:s.hash!==null&&s.enabled===1&&s.revoked===null} as const;
}
export function normalizeManagedOBSTokenMutation(raw:unknown):Mutation|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>,action=r.action;
 if(typeof action!=="string"||!["issue","rotate","revoke"].includes(action)||r.confirm!==true||typeof r.context!=="string"||!/^[a-f0-9]{64}$/u.test(r.context))return null;
 if(action==="revoke")return Object.keys(r).sort().join(",")==="action,confirm,context"?{action,confirm:true,context:r.context}:null;
 if((action!=="issue"&&action!=="rotate")||Object.keys(r).sort().join(",")!=="action,confirm,context,ttlSeconds"||!MANAGED_OBS_TOKEN_TTLS.includes(r.ttlSeconds as Ttl))return null;
 return {action,confirm:true,context:r.context,ttlSeconds:r.ttlSeconds as Ttl};
}
/** No automatic token creation, replay, provider action or source grant.
 * The current durable token and exact tenant/session/schema are compared at
 * the final SQL statement. New issuance is refused while the existing site
 * has an unexpired alert, so new credentials cannot replay recent alerts. */
export async function mutateManagedOBSToken(env:Env,siteId:string,actor:ManagedLifecycleActor,raw:unknown){
 const m=normalizeManagedOBSTokenMutation(raw);if(!m||!managedOBSTokenReady(env,siteId))return {code:"blocked"} as const;
 const s=await snapshot(env,siteId,actor);if(!s||s.context!==m.context)return {code:"conflict"} as const;
 if(m.action==="revoke"?!(s.hash&&s.enabled===1&&s.revoked===null):s.pending||(m.action==="rotate"?s.state!=="active":s.state==="active"))return {code:"conflict"} as const;
 try{
  const issued=m.action==="revoke"?null:await createChatbotOverlayToken(Date.now(),m.ttlSeconds!*1000);
  const now=Date.now(),f=managedLifecycleRequestFence(env,siteId,actor,now);
  const guard=`(${f.sql}) AND (${schemaSQL})`,args=[...f.values,...schemaArgs];
  const current="site_id=? AND overlay_id='main' AND token_hash=? AND enabled=? AND expires_at_ms=? AND revoked_at_ms IS ?";
  const currentArgs=[siteId,s.hash,s.enabled,s.expires,s.revoked];
  let stmt:D1PreparedStatement;
  if(!issued){
   stmt=env.DB.prepare(`UPDATE chatbot_overlay_tokens SET enabled=0,revoked_at_ms=? WHERE ${current} AND ${guard}`).bind(now,...currentArgs,...args);
  }else if(!s.hash){
   stmt=env.DB.prepare(`INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms,revoked_at_ms,rate_window_start_ms,rate_count)
   SELECT ?,'main',?,1,?,NULL,0,0 WHERE ${guard} AND ${noPending}
   AND NOT EXISTS(SELECT 1 FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main')`)
    .bind(siteId,issued.tokenHash,issued.expiresAtMs,...args,siteId,now,siteId);
  }else{
   // Expiration can pass between preview and commit. A rotation must still
   // rotate a live token; a new issue must still replace an inactive token.
   const life=m.action==="rotate"?"enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?":"(enabled=0 OR revoked_at_ms IS NOT NULL OR expires_at_ms<=?)";
   stmt=env.DB.prepare(`UPDATE chatbot_overlay_tokens SET token_hash=?,enabled=1,expires_at_ms=?,revoked_at_ms=NULL,rate_window_start_ms=0,rate_count=0
    WHERE ${current} AND (${life}) AND ${guard} AND ${noPending}`)
    .bind(issued.tokenHash,issued.expiresAtMs,...currentArgs,now,...args,siteId,now);
  }
  const result=await stmt.run();if(!result.success||result.meta.changes!==1)return {code:"conflict"} as const;
  const after=await snapshot(env,siteId,actor);if(!after||after.hash!==(issued?.tokenHash??s.hash)||after.state!==(issued?"active":"revoked"))return {code:"uncertain"} as const;
  if(!issued)return {code:"accepted",state:"revoked"} as const;
  if(after.expires!==issued.expiresAtMs)return {code:"uncertain"} as const;
  return {code:"accepted",state:"active",url:new URL("/overlay/chatbot#"+issued.token,actor.host!.origin).href,expiresAtMs:issued.expiresAtMs} as const;
 }catch{return {code:"uncertain"} as const;}
}
