import type {Env} from "../types/env";
import {hashChatbotOverlayToken,MANAGED_OBS_TEST_KIND} from "./chatbot-overlay";
import {managedOBSTestReady} from "./managed-obs-test";
import {MANAGED_OBS_TOKEN_TABLE_SCHEMA,MANAGED_OBS_EVENT_TABLE_SCHEMA} from "./managed-obs-token";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";

const RECEIPT_SCHEMA=`CREATE TABLE managed_obs_test_display_receipts (
 site_id TEXT NOT NULL,overlay_id TEXT NOT NULL CHECK(overlay_id='main'),event_id TEXT NOT NULL,
 reported_at_ms INTEGER NOT NULL CHECK(typeof(reported_at_ms)='integer' AND reported_at_ms>=0),
 PRIMARY KEY(site_id,overlay_id,event_id),
 FOREIGN KEY(site_id,overlay_id,event_id) REFERENCES chatbot_overlay_events(site_id,overlay_id,event_id) ON DELETE CASCADE
)`;
const DETAILS_SCHEMA=`CREATE TABLE chatbot_overlay_event_details (
  site_id TEXT NOT NULL,
  overlay_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  display_text TEXT CHECK(display_text IS NULL OR length(display_text) BETWEEN 1 AND 120),
  amount INTEGER CHECK(amount IS NULL OR (typeof(amount)='integer' AND amount BETWEEN 0 AND 1000000000)),
  PRIMARY KEY(site_id,overlay_id,event_id),
  FOREIGN KEY(site_id,overlay_id,event_id) REFERENCES chatbot_overlay_events(site_id,overlay_id,event_id) ON DELETE CASCADE,
  CHECK(display_text IS NOT NULL OR amount IS NOT NULL)
)`;
const GUARD="(SELECT count(*) FROM sqlite_master WHERE type='table' AND ((name='chatbot_overlay_tokens' AND sql=?) OR (name='chatbot_overlay_events' AND sql=?) OR (name='managed_obs_test_display_receipts' AND sql=?) OR (name='chatbot_overlay_event_details' AND sql=?)))=4 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND tbl_name IN ('chatbot_overlay_tokens','chatbot_overlay_events','managed_obs_test_display_receipts','chatbot_overlay_event_details'))";
const SCHEMA=[MANAGED_OBS_TOKEN_TABLE_SCHEMA,MANAGED_OBS_EVENT_TABLE_SCHEMA,RECEIPT_SCHEMA,DETAILS_SCHEMA];
const NO_DETAILS="NOT EXISTS(SELECT 1 FROM chatbot_overlay_event_details d WHERE d.site_id=e.site_id AND d.overlay_id=e.overlay_id AND d.event_id=e.event_id)";
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const integer=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const TOKEN_GUARD="EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=? AND t.overlay_id='main' AND t.token_hash=? AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?)";
export function managedOBSTestReceiptReady(env:Env,siteId:string){return env.TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY==="enabled"&&managedOBSTestReady(env,siteId);}
export async function managedOBSTestReceiptStorageReady(env:Env,siteId:string){
 if(!managedOBSTestReceiptReady(env,siteId))return false;
 try{return (await env.DB.prepare(`SELECT (${GUARD}) AS ready`).bind(...SCHEMA).first<{ready:number}>())?.ready===1;}catch{return false;}
}
export function normalizeManagedOBSTestReceipt(raw:unknown):string|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;return Object.keys(r).join(",")==="eventId"&&typeof r.eventId==="string"&&ID.test(r.eventId)?r.eventId:null;
}
export async function recordManagedOBSTestDisplay(env:Env,siteId:string,rawToken:string,raw:unknown):Promise<boolean>{
 const id=normalizeManagedOBSTestReceipt(raw);if(!id||!managedOBSTestReceiptReady(env,siteId))return false;
 try{
  const hash=await hashChatbotOverlayToken(rawToken);if(!hash)return false;const now=Date.now();
  // Only an existing own current silent test can be acknowledged. No token
  // material, browser identity, payload, audio, or provider data is stored.
  const result=await env.DB.prepare(`INSERT INTO managed_obs_test_display_receipts(site_id,overlay_id,event_id,reported_at_ms)
   SELECT e.site_id,e.overlay_id,e.event_id,? FROM chatbot_overlay_events e
   WHERE e.site_id=? AND e.overlay_id='main' AND e.event_id=? AND e.kind=? AND e.occurred_at_ms<=? AND e.expires_at_ms>? AND e.expires_at_ms-e.occurred_at_ms=60000
   AND (${GUARD}) AND (${TOKEN_GUARD}) AND (${NO_DETAILS})
   AND NOT EXISTS(SELECT 1 FROM managed_obs_test_display_receipts r WHERE r.site_id=e.site_id AND r.overlay_id=e.overlay_id AND r.event_id=e.event_id)`)
   .bind(now,siteId,id,MANAGED_OBS_TEST_KIND,now,now,...SCHEMA,siteId,hash,now).run();
  if(!result.success)return false;
  const after=Date.now(),proof=await env.DB.prepare(`SELECT 1 AS accepted FROM managed_obs_test_display_receipts r JOIN chatbot_overlay_events e ON e.site_id=r.site_id AND e.overlay_id=r.overlay_id AND e.event_id=r.event_id
   WHERE r.site_id=? AND r.overlay_id='main' AND r.event_id=? AND e.kind=? AND e.occurred_at_ms<=r.reported_at_ms AND r.reported_at_ms<e.expires_at_ms
   AND e.expires_at_ms>? AND e.expires_at_ms-e.occurred_at_ms=60000 AND (${GUARD}) AND (${TOKEN_GUARD}) AND (${NO_DETAILS})`)
   .bind(siteId,id,MANAGED_OBS_TEST_KIND,after,...SCHEMA,siteId,hash,after).first<{accepted:number}>();
  return proof?.accepted===1;
 }catch{return false;}
}
export async function readManagedOBSTestReceiptStatus(env:Env,siteId:string,actor:ManagedLifecycleActor){
 if(!managedOBSTestReceiptReady(env,siteId))return {code:"disabled"} as const;
 if(!actor.host)return {code:"unavailable"} as const;
 try{
  const now=Date.now(),f=managedLifecycleRequestFence(env,siteId,actor,now);
  const r=await env.DB.prepare(`SELECT (${f.sql}) authorized,(${GUARD}) schema,
     e.event_id id,e.occurred_at_ms occurred,e.expires_at_ms expires,r.reported_at_ms reported,(${NO_DETAILS}) noDetails
     FROM (SELECT 1) q LEFT JOIN chatbot_overlay_events e ON e.site_id=? AND e.overlay_id='main' AND e.event_id=(SELECT event_id FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND kind=? ORDER BY occurred_at_ms DESC,event_id DESC LIMIT 1)
     LEFT JOIN managed_obs_test_display_receipts r ON r.site_id=e.site_id AND r.overlay_id=e.overlay_id AND r.event_id=e.event_id`)
     .bind(...f.values,...SCHEMA,siteId,siteId,MANAGED_OBS_TEST_KIND).first<{authorized:number;schema:number;id:string|null;occurred:number|null;expires:number|null;reported:number|null;noDetails:number}>();
  if(!r||r.authorized!==1||r.schema!==1)return {code:"unavailable"} as const;
  if(r.id===null&&r.occurred===null&&r.expires===null&&r.reported===null)return {code:"ok",state:"none"} as const;
  if(r.noDetails!==1||typeof r.id!=="string"||!ID.test(r.id)||!integer(r.occurred)||!integer(r.expires)||r.occurred>now||r.expires-r.occurred!==60000)return {code:"unavailable"} as const;
  if(r.reported!==null&&(!integer(r.reported)||r.reported<r.occurred||r.reported>=r.expires||r.reported>now))return {code:"unavailable"} as const;
  return {code:"ok",state:r.reported!==null?"reported":r.expires<=now?"expired":"waiting"} as const;
 }catch{return {code:"unavailable"} as const;}
}
