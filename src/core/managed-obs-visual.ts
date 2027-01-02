import type {Env} from "../types/env";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {MANAGED_OBS_TOKEN_TABLE_SCHEMA} from "./managed-obs-token";
export const OBS_VISUAL_PRESETS=["original","compact-contrast","large-contrast"] as const;
export type OBSVisualPreset=typeof OBS_VISUAL_PRESETS[number];
const DEFAULT:OBSVisualPreset="original";
const preset=(v:unknown):v is OBSVisualPreset=>typeof v==="string"&&OBS_VISUAL_PRESETS.includes(v as OBSVisualPreset);
const integer=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const hex=/^[a-f0-9]{64}$/u;
const digest=async(data:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(data))),n=>n.toString(16).padStart(2,"0")).join("");
const VISUAL_SCHEMA=`CREATE TABLE managed_obs_visual_presets (
 site_id TEXT NOT NULL,
 overlay_id TEXT NOT NULL CHECK(overlay_id='main'),
 token_hash TEXT NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 preset TEXT NOT NULL CHECK(preset IN ('original','compact-contrast','large-contrast')),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000000000),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms>=0),
 PRIMARY KEY(site_id,overlay_id),
 FOREIGN KEY(site_id,overlay_id) REFERENCES chatbot_overlay_tokens(site_id,overlay_id) ON DELETE CASCADE
)`;
const SCHEMA="(SELECT count(*) FROM sqlite_master WHERE type='table' AND ((name='chatbot_overlay_tokens' AND sql=?) OR (name='managed_obs_visual_presets' AND sql=?)))=2 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND tbl_name IN ('chatbot_overlay_tokens','managed_obs_visual_presets'))";
// The public projection has an even narrower gate: inspect schema only when
// an authenticated, current, non-default preset could actually be returned.
// One filtered catalog pass checks both exact DDLs and rejects target triggers.
const PROJECTION_SCHEMA="(SELECT count(*)=2 AND sum(CASE WHEN type='trigger' THEN 1 ELSE 0 END)=0 FROM sqlite_master WHERE (type='table' AND ((name='chatbot_overlay_tokens' AND sql=?) OR (name='managed_obs_visual_presets' AND sql=?))) OR (type='trigger' AND tbl_name IN ('chatbot_overlay_tokens','managed_obs_visual_presets')))";
const SCHEMA_ARGS=[MANAGED_OBS_TOKEN_TABLE_SCHEMA,VISUAL_SCHEMA];
export const managedOBSVisualReady=(env:Env,site:string)=>env.TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY==="enabled"&&env.TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY==="enabled"&&managedTenantRuntimeAllowed(env,site);
type Row={authorized:number;schema:number;hash:string|null;tokenEnabled:number|null;tokenExpires:number|null;tokenRevoked:number|null;exists:number;storedHash:string|null;actorId:string|null;actorCurrent:number;preset:string|null;version:number|null;updatedAt:number|null};
function activeToken(r:Row,now:number){return typeof r.hash==="string"&&hex.test(r.hash)&&r.tokenEnabled===1&&integer(r.tokenExpires)&&r.tokenExpires>now&&r.tokenRevoked===null;}
function activePreset(r:Row,now:number){return activeToken(r,now)&&r.exists===1&&r.storedHash===r.hash&&r.actorCurrent===1;}
function valid(r:Row){return r.authorized===1&&r.schema===1&&[0,1].includes(r.exists)&&[0,1].includes(r.actorCurrent)&&
 (r.hash===null?r.tokenEnabled===null&&r.tokenExpires===null&&r.tokenRevoked===null:hex.test(r.hash)&&[0,1].includes(r.tokenEnabled!)&&integer(r.tokenExpires)&&(r.tokenRevoked===null||integer(r.tokenRevoked)))&&
 (r.exists===0?r.storedHash===null&&r.actorId===null&&r.preset===null&&r.version===null&&r.updatedAt===null:typeof r.storedHash==="string"&&hex.test(r.storedHash)&&typeof r.actorId==="string"&&r.actorId.length>=1&&r.actorId.length<=128&&preset(r.preset)&&integer(r.version)&&r.version>=1&&r.version<=1_000_000_000&&integer(r.updatedAt)&&r.updatedAt<Number.MAX_SAFE_INTEGER);}
async function row(env:Env,site:string,actor:ManagedLifecycleActor,now:number){
 if(!managedOBSVisualReady(env,site)||!actor.host||!integer(now))return null;
 const f=managedLifecycleRequestFence(env,site,actor,now);
 return await env.DB.prepare(`SELECT (${f.sql}) authorized,(${SCHEMA}) schema,t.token_hash hash,t.enabled tokenEnabled,t.expires_at_ms tokenExpires,t.revoked_at_ms tokenRevoked,
  (v.site_id IS NOT NULL) "exists",v.token_hash storedHash,v.actor_id actorId,
  EXISTS(SELECT 1 FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1 WHERE m.site_id=v.site_id AND m.user_id=v.actor_id AND m.role='admin' AND m.status='active') actorCurrent,
  v.preset,v.version,v.updated_at_ms updatedAt FROM (SELECT 1) q LEFT JOIN chatbot_overlay_tokens t ON t.site_id=? AND t.overlay_id='main'
  LEFT JOIN managed_obs_visual_presets v ON v.site_id=t.site_id AND v.overlay_id=t.overlay_id`).bind(...f.values,...SCHEMA_ARGS,site).first<Row>();
}
async function snapshot(env:Env,site:string,actor:ManagedLifecycleActor){
 try{
  const r=await row(env,site,actor,Date.now());if(!r||!valid(r))return null;
  const now=Date.now(),canSave=activeToken(r,now),active=activePreset(r,now);
  const context=await digest(JSON.stringify(["obs-visual-v1",site,actor.host!.origin,actor.userId,actor.sessionHash,r,canSave,active]));
  const again=await row(env,site,actor,Date.now());if(!again||JSON.stringify(again)!==JSON.stringify(r)||activeToken(again,Date.now())!==canSave||activePreset(again,Date.now())!==active)return null;
  return {r,context,canSave,active,preset:(active?r.preset:DEFAULT) as OBSVisualPreset};
 }catch{return null;}
}
type Snapshot=NonNullable<Awaited<ReturnType<typeof snapshot>>>;
const project=(s:Snapshot)=>({context:s.context,preset:s.preset,stored:s.r.exists===1,active:s.active,canSave:s.canSave});
export async function readManagedOBSVisual(env:Env,site:string,actor:ManagedLifecycleActor){
 if(!managedOBSVisualReady(env,site))return {code:"disabled"} as const;
 const s=await snapshot(env,site,actor);return s?{code:"ok",...project(s)} as const:{code:"unavailable"} as const;
}
export function normalizeManagedOBSVisualMutation(raw:unknown):{context:string;preset:OBSVisualPreset;confirm:true}|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;return Object.keys(r).sort().join(",")==="confirm,context,preset"&&r.confirm===true&&typeof r.context==="string"&&hex.test(r.context)&&preset(r.preset)?{context:r.context,preset:r.preset,confirm:true}:null;
}
/** Separate explicit preset consent. No CSS strings/user content, no URL or
 * position changes, no sound, chat, EventSub, existing setting mutation. */
export async function saveManagedOBSVisual(env:Env,site:string,actor:ManagedLifecycleActor,raw:unknown){
 const m=normalizeManagedOBSVisualMutation(raw);if(!m||!managedOBSVisualReady(env,site))return {code:"blocked"} as const;
 const s=await snapshot(env,site,actor);if(!s||!s.canSave||s.context!==m.context)return {code:"conflict"} as const;
 const r=s.r,now=Date.now(),updatedAt=Math.max(now,(r.updatedAt??0)+1),next=(r.version??0)+1;
 if(!integer(updatedAt)||updatedAt>=Number.MAX_SAFE_INTEGER||next>1_000_000_000)return {code:"conflict"} as const;
 if(s.active&&s.preset===m.preset||!s.active&&m.preset===DEFAULT){const current=await snapshot(env,site,actor);return current?.context===s.context&&current.canSave?{code:"accepted",...project(current)} as const:{code:"conflict"} as const;}
 const f=managedLifecycleRequestFence(env,site,actor,now),guard=`(${f.sql}) AND (${SCHEMA}) AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=? AND t.overlay_id='main' AND t.token_hash=? AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms=? AND t.expires_at_ms>?)`;
 const args=[...f.values,...SCHEMA_ARGS,site,r.hash,r.tokenExpires,now],data=[r.hash,actor.userId,m.preset,next,updatedAt];
 try{
  const stmt=r.exists===0?env.DB.prepare(`INSERT INTO managed_obs_visual_presets(site_id,overlay_id,token_hash,actor_id,preset,version,updated_at_ms)
   SELECT ?,'main',?,?,?,?,? WHERE ${guard} ON CONFLICT DO NOTHING`).bind(site,...data,...args):
   env.DB.prepare(`UPDATE managed_obs_visual_presets SET token_hash=?,actor_id=?,preset=?,version=?,updated_at_ms=? WHERE site_id=? AND overlay_id='main' AND token_hash=? AND actor_id=? AND preset=? AND version=? AND updated_at_ms=? AND ${guard}`).bind(...data,site,r.storedHash,r.actorId,r.preset,r.version,r.updatedAt,...args);
  const result=await stmt.run();if(!result.success||result.meta.changes!==1)return {code:"conflict"} as const;
  const after=await snapshot(env,site,actor);if(!after||after.r.hash!==r.hash||!after.canSave||!after.active||after.r.version!==next||after.r.updatedAt!==updatedAt||after.preset!==m.preset)return {code:"uncertain"} as const;
  return {code:"accepted",...project(after)} as const;
 }catch{return {code:"uncertain"} as const;}
}
/** Read-only, sampled after existing overlay bearer allowance; exact live
 * hash and active admin grant fence, no identity/hash leaves worker. */
export async function readManagedOBSVisualProjection(env:Env,site:string,hash:string,now:number):Promise<{preset:Exclude<OBSVisualPreset,"original">;validForMs:number}|null>{
 if(!managedOBSVisualReady(env,site)||!hex.test(hash)||!integer(now))return null;
 try{
  const r=await env.DB.prepare(`SELECT v.preset,t.expires_at_ms expires,
   CASE WHEN v.preset IN ('compact-contrast','large-contrast') THEN (${PROJECTION_SCHEMA}) ELSE 1 END schema
   FROM managed_obs_visual_presets v JOIN chatbot_overlay_tokens t ON t.site_id=v.site_id AND t.overlay_id=v.overlay_id AND t.token_hash=v.token_hash
   JOIN site_memberships m ON m.site_id=v.site_id AND m.user_id=v.actor_id AND m.role='admin' AND m.status='active' JOIN users u ON u.id=m.user_id AND u.is_active=1
   WHERE v.site_id=? AND v.overlay_id='main' AND v.token_hash=? AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?`).bind(...SCHEMA_ARGS,site,hash,now).first<{preset:string;expires:number;schema:number}>();
  if(!r||r.schema!==1||!preset(r.preset)||r.preset===DEFAULT||!integer(r.expires)||r.expires<=now||!managedOBSVisualReady(env,site))return null;
  return {preset:r.preset as Exclude<OBSVisualPreset,"original">,validForMs:Math.min(20000,r.expires-now)};
 }catch{return null;}
}
