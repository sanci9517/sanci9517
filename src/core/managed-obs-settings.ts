import type {Env} from "../types/env";
import {normalizeChatbotOverlaySettings,DEFAULT_CHATBOT_OVERLAY_SETTINGS,type ChatbotOverlaySettings} from "./chatbot-overlay";
import {managedLifecycleRequestFence,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {MANAGED_OBS_TOKEN_TABLE_SCHEMA} from "./managed-obs-token";
const SETTINGS_SCHEMA=`CREATE TABLE chatbot_overlay_settings (
  site_id TEXT NOT NULL,
  overlay_id TEXT NOT NULL,
  sound TEXT NOT NULL DEFAULT 'off' CHECK(sound IN ('off','chime')),
  tts INTEGER NOT NULL DEFAULT 0 CHECK(tts IN (0,1)),
  muted INTEGER NOT NULL DEFAULT 0 CHECK(muted IN (0,1)),
  volume INTEGER NOT NULL DEFAULT 35 CHECK(typeof(volume)='integer' AND volume BETWEEN 0 AND 100),
  duration_ms INTEGER NOT NULL DEFAULT 5000 CHECK(typeof(duration_ms)='integer' AND duration_ms BETWEEN 3000 AND 10000),
  locale TEXT NOT NULL DEFAULT 'hu-HU' CHECK(locale IN ('hu-HU','en-US')),
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY(site_id,overlay_id),
  FOREIGN KEY(site_id,overlay_id) REFERENCES chatbot_overlay_tokens(site_id,overlay_id) ON DELETE CASCADE
)`;
const SCHEMA="(SELECT count(*) FROM sqlite_master WHERE type='table' AND ((name='chatbot_overlay_tokens' AND sql=?) OR (name='chatbot_overlay_settings' AND sql=?)))=2 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND tbl_name IN ('chatbot_overlay_tokens','chatbot_overlay_settings'))";
const SCHEMA_ARGS=[MANAGED_OBS_TOKEN_TABLE_SCHEMA,SETTINGS_SCHEMA];
type Row={authorized:number;schema:number;hash:string|null;tokenEnabled:number|null;tokenExpires:number|null;tokenRevoked:number|null;settingsExists:number;sound:string|null;tts:number|null;muted:number|null;volume:number|null;durationMs:number|null;locale:string|null;updatedAt:number|null};
type Snapshot=Readonly<{row:Row;settings:ChatbotOverlaySettings;canSave:boolean;context:string}>;
const integer=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const digest=async(data:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(data))),n=>n.toString(16).padStart(2,"0")).join("");
export function managedOBSSettingsReady(env:Env,siteId:string){return env.TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY==="enabled"&&managedTenantRuntimeAllowed(env,siteId);}
async function row(env:Env,siteId:string,actor:ManagedLifecycleActor,now:number){
 if(!managedOBSSettingsReady(env,siteId)||!actor.host||!integer(now))return null;
 const f=managedLifecycleRequestFence(env,siteId,actor,now);
 return await env.DB.prepare(`SELECT (${f.sql}) authorized,(${SCHEMA}) schema,t.token_hash hash,t.enabled tokenEnabled,t.expires_at_ms tokenExpires,t.revoked_at_ms tokenRevoked,
  (s.site_id IS NOT NULL) settingsExists,s.sound,s.tts,s.muted,s.volume,s.duration_ms durationMs,s.locale,s.updated_at_ms updatedAt
  FROM (SELECT 1) q LEFT JOIN chatbot_overlay_tokens t ON t.site_id=? AND t.overlay_id='main'
  LEFT JOIN chatbot_overlay_settings s ON s.site_id=t.site_id AND s.overlay_id=t.overlay_id`)
 .bind(...f.values,...SCHEMA_ARGS,siteId).first<Row>();
}
function active(r:Row,now:number){return typeof r.hash==="string"&&/^[a-f0-9]{64}$/u.test(r.hash)&&r.tokenEnabled===1&&integer(r.tokenExpires)&&r.tokenExpires>now&&r.tokenRevoked===null;}
function parseSettings(r:Row):ChatbotOverlaySettings|null{
 if(r.settingsExists===0)return r.sound===null&&r.tts===null&&r.muted===null&&r.volume===null&&r.durationMs===null&&r.locale===null&&r.updatedAt===null?{...DEFAULT_CHATBOT_OVERLAY_SETTINGS}:null;
 if(r.settingsExists!==1||!integer(r.updatedAt)||r.updatedAt===Number.MAX_SAFE_INTEGER||![0,1].includes(r.tts!)||![0,1].includes(r.muted!))return null;
 return normalizeChatbotOverlaySettings({sound:r.sound,tts:r.tts===1,muted:r.muted===1,volume:r.volume,durationMs:r.durationMs,locale:r.locale});
}
async function snapshot(env:Env,siteId:string,actor:ManagedLifecycleActor):Promise<Snapshot|null>{
 try{
  const now=Date.now(),r=await row(env,siteId,actor,now);
  if(!r||r.authorized!==1||r.schema!==1)return null;
  if(r.hash===null?(r.tokenEnabled!==null||r.tokenExpires!==null||r.tokenRevoked!==null):(!/^[a-f0-9]{64}$/u.test(r.hash)||![0,1].includes(r.tokenEnabled!)||!integer(r.tokenExpires)||r.tokenRevoked!==null&&!integer(r.tokenRevoked)))return null;
  const settings=parseSettings(r);if(!settings)return null;
  const canSave=active(r,now),context=await digest(JSON.stringify(["obs-settings-v1",siteId,actor.host!.origin,actor.userId,actor.sessionHash,r,canSave]));
  const again=await row(env,siteId,actor,Date.now());
  if(!again||JSON.stringify(again)!==JSON.stringify(r)||active(again,Date.now())!==canSave)return null;
  return {row:r,settings,canSave,context};
 }catch{return null;}
}
const project=(s:Snapshot)=>({context:s.context,settings:s.settings,stored:s.row.settingsExists===1,canSave:s.canSave});
export async function readManagedOBSSettings(env:Env,siteId:string,actor:ManagedLifecycleActor){
 if(!managedOBSSettingsReady(env,siteId))return {code:"disabled"} as const;
 const s=await snapshot(env,siteId,actor);return s?{code:"ok",...project(s)} as const:{code:"unavailable"} as const;
}
export function normalizeManagedOBSSettingsMutation(raw:unknown):{context:string;settings:ChatbotOverlaySettings;confirm:true}|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;if(Object.keys(r).sort().join(",")!=="confirm,context,settings"||r.confirm!==true||typeof r.context!=="string"||!/^[a-f0-9]{64}$/u.test(r.context))return null;
 const settings=normalizeChatbotOverlaySettings(r.settings);return settings?{context:r.context,settings,confirm:true}:null;
}
/** Separate from issuing an OBS token. Save affects the exact current active
 * browser source only after explicit confirmation and atomic previous-value
 * CAS. Poll rate counters are intentionally outside the identity snapshot. */
export async function saveManagedOBSSettings(env:Env,siteId:string,actor:ManagedLifecycleActor,raw:unknown){
 const m=normalizeManagedOBSSettingsMutation(raw);
 if(!m||!managedOBSSettingsReady(env,siteId))return {code:"blocked"} as const;
 const s=await snapshot(env,siteId,actor);if(!s||!s.canSave||s.context!==m.context)return {code:"conflict"} as const;
 const r=s.row,v=m.settings,now=Date.now(),updatedAt=Math.max(now,(r.updatedAt??0)+1);
 if(!integer(updatedAt)||updatedAt>=Number.MAX_SAFE_INTEGER)return {code:"conflict"} as const;
 // A no-change request is not a write. Re-check snapshot and exact grant to
 // avoid issuing a successful response for a stale selection.
 if(r.settingsExists===1&&JSON.stringify(s.settings)===JSON.stringify(v)){const current=await snapshot(env,siteId,actor);return current?.context===s.context&&current.canSave?{code:"accepted",...project(current)} as const:{code:"conflict"} as const;}
 const f=managedLifecycleRequestFence(env,siteId,actor,now);
 const guard=`(${f.sql}) AND (${SCHEMA}) AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=? AND t.overlay_id='main' AND t.token_hash=? AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms=? AND t.expires_at_ms>?)`;
 const args=[...f.values,...SCHEMA_ARGS,siteId,r.hash,r.tokenExpires,now];
 const data=[v.sound,Number(v.tts),Number(v.muted),v.volume,v.durationMs,v.locale,updatedAt];
 try{
  const stmt=r.settingsExists===0?
    env.DB.prepare(`INSERT INTO chatbot_overlay_settings(site_id,overlay_id,sound,tts,muted,volume,duration_ms,locale,updated_at_ms)
     SELECT ?,'main',?,?,?,?,?,?,? WHERE ${guard} AND NOT EXISTS(SELECT 1 FROM chatbot_overlay_settings WHERE site_id=? AND overlay_id='main')`).bind(siteId,...data,...args,siteId):
    env.DB.prepare(`UPDATE chatbot_overlay_settings SET sound=?,tts=?,muted=?,volume=?,duration_ms=?,locale=?,updated_at_ms=?
     WHERE site_id=? AND overlay_id='main' AND sound=? AND tts=? AND muted=? AND volume=? AND duration_ms=? AND locale=? AND updated_at_ms=? AND ${guard}`)
      .bind(...data,siteId,r.sound,r.tts,r.muted,r.volume,r.durationMs,r.locale,r.updatedAt,...args);
  const result=await stmt.run();if(!result.success||result.meta.changes!==1)return {code:"conflict"} as const;
  const after=await snapshot(env,siteId,actor);
  if(!after||after.row.hash!==r.hash||!after.canSave||after.row.updatedAt!==updatedAt||JSON.stringify(after.settings)!==JSON.stringify(v))return {code:"uncertain"} as const;
  return {code:"accepted",...project(after)} as const;
 }catch{return {code:"uncertain"} as const;}
}
