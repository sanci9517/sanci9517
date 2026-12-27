import type {Env} from "../types/env";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {MANAGED_OBS_TOKEN_TABLE_SCHEMA,MANAGED_OBS_EVENT_TABLE_SCHEMA} from "./managed-obs-token";
import {MANAGED_OBS_TEST_KIND} from "./chatbot-overlay";

const WINDOW=30_000,TTL=60_000;
const TABLE_GUARD="(SELECT count(*) FROM sqlite_master WHERE type='table' AND ((name='chatbot_overlay_tokens' AND sql=?) OR (name='chatbot_overlay_events' AND sql=?)))=2 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND tbl_name IN ('chatbot_overlay_tokens','chatbot_overlay_events'))";
const SCHEMA=[MANAGED_OBS_TOKEN_TABLE_SCHEMA,MANAGED_OBS_EVENT_TABLE_SCHEMA];
const EMPTY="NOT EXISTS(SELECT 1 FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND expires_at_ms>?) AND (SELECT count(*) FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND occurred_at_ms>?)<10";
type Row={authorized:number;schema:number;hash:string|null;enabled:number|null;expires:number|null;revoked:number|null;available:number};
type Snapshot={row:Row;context:string;validUntilMs:number;canTest:boolean};
const integer=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
export function managedOBSTestReady(env:Env,siteId:string){return env.TWITCH_MANAGED_BOT_OVERLAY_TEST_READY==="enabled"&&managedTenantRuntimeAllowed(env,siteId);}
async function row(env:Env,siteId:string,actor:ManagedLifecycleActor,now:number){
 if(!managedOBSTestReady(env,siteId)||!actor.host||!integer(now))return null;
 const fence=managedLifecycleRequestFence(env,siteId,actor,now);
 return await env.DB.prepare(`SELECT (${fence.sql}) authorized,(${TABLE_GUARD}) schema,(${EMPTY}) available,
 t.token_hash hash,t.enabled,t.expires_at_ms expires,t.revoked_at_ms revoked
 FROM (SELECT 1) q LEFT JOIN chatbot_overlay_tokens t ON t.site_id=? AND t.overlay_id='main'`)
 .bind(...fence.values,...SCHEMA,siteId,now,siteId,now-60_000,siteId).first<Row>();
}
function valid(r:Row){return r.authorized===1&&r.schema===1&&[0,1].includes(r.available)&&(r.hash===null?r.enabled===null&&r.expires===null&&r.revoked===null:typeof r.hash==="string"&&/^[a-f0-9]{64}$/u.test(r.hash)&&[0,1].includes(r.enabled!)&&integer(r.expires)&&(r.revoked===null||integer(r.revoked)));}
function active(r:Row,now:number){return r.hash!==null&&r.enabled===1&&r.revoked===null&&integer(r.expires)&&r.expires>now;}
async function snapshot(env:Env,siteId:string,actor:ManagedLifecycleActor):Promise<Snapshot|null>{
 try{
  const now=Date.now(),validUntilMs=(Math.floor(now/WINDOW)+1)*WINDOW,r=await row(env,siteId,actor,now);
  if(!r||!valid(r))return null;
  const canTest=active(r,now)&&r.available===1&&validUntilMs-now>=1000;
  // No secret or token hash is returned. The short-lived context commits to
  // the exact session, current token, grant, and fixed server time window.
  const context=await digest(JSON.stringify(["obs-silent-test-v1",siteId,actor.host!.origin,actor.userId,actor.sessionHash,r,validUntilMs,canTest]));
  const again=await row(env,siteId,actor,Date.now());
  if(!again||JSON.stringify(again)!==JSON.stringify(r)||Date.now()>=validUntilMs||active(again,Date.now())!==active(r,now))return null;
  return {row:r,context,validUntilMs,canTest};
 }catch{return null;}
}
export async function readManagedOBSTest(env:Env,siteId:string,actor:ManagedLifecycleActor){
 if(!managedOBSTestReady(env,siteId))return {code:"disabled"} as const;
 const s=await snapshot(env,siteId,actor);
 return s?{code:"ok",context:s.context,validUntilMs:s.validUntilMs,canTest:s.canTest} as const:{code:"unavailable"} as const;
}
export function normalizeManagedOBSTest(raw:unknown):{confirm:true;context:string}|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 return Object.keys(v).sort().join(",")==="confirm,context"&&v.confirm===true&&typeof v.context==="string"&&/^[a-f0-9]{64}$/u.test(v.context)?{confirm:true,context:v.context}:null;
}
export async function sendManagedOBSTest(env:Env,siteId:string,actor:ManagedLifecycleActor,raw:unknown){
 const m=normalizeManagedOBSTest(raw);
 if(!m||!managedOBSTestReady(env,siteId))return {code:"blocked"} as const;
 const s=await snapshot(env,siteId,actor);if(!s?.canTest||s.context!==m.context)return {code:"conflict"} as const;
 const r=s.row,h=await digest(JSON.stringify(["obs-silent-test-id-v1",s.context])),id=h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-8"+h.slice(17,20)+"-"+h.slice(20,32);
 const now=Date.now(),expiry=now+TTL;if(now>=s.validUntilMs||!active(r,now))return {code:"conflict"} as const;
 const fence=managedLifecycleRequestFence(env,siteId,actor,now);
 try{
  // Atomic tenant+session+token+schema+queue fence; no user input, no event
  // details, no provider call, no automatic retry. TTL outlives context.
  const inserted=await env.DB.prepare(`INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms)
   SELECT ?,'main',?,?,?,? WHERE (${fence.sql}) AND (${TABLE_GUARD})
   AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main' AND token_hash=? AND enabled=1 AND expires_at_ms=? AND expires_at_ms>? AND revoked_at_ms IS NULL)
   AND (${EMPTY}) AND NOT EXISTS(SELECT 1 FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND event_id=?)`)
   .bind(siteId,id,MANAGED_OBS_TEST_KIND,now,expiry,...fence.values,...SCHEMA,siteId,r.hash,r.expires,now,siteId,now,siteId,now-60_000,siteId,id).run();
  if(!inserted.success||inserted.meta.changes!==1)return {code:"conflict"} as const;
  const after=await row(env,siteId,actor,Date.now());
  if(!after||!valid(after)||!active(after,Date.now())||after.hash!==r.hash||after.expires!==r.expires)return {code:"uncertain"} as const;
  const proof=await env.DB.prepare("SELECT 1 AS accepted FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND event_id=? AND kind=? AND occurred_at_ms=? AND expires_at_ms=?").bind(siteId,id,MANAGED_OBS_TEST_KIND,now,expiry).first<{accepted:number}>();
  return proof?.accepted===1?{code:"accepted"} as const:{code:"uncertain"} as const;
 }catch{return {code:"uncertain"} as const;}
}
