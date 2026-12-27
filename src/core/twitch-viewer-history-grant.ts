/** Independent private history consent scoped to the exact viewer grant. */
import type {Env} from "../types/env";
import {currentViewerGrantActivation} from "./twitch-viewer-auth-grant";
import type {ViewerSessionScope} from "./twitch-viewer-session";
import {managedLifecycleRequestFence,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedModerationActivationCTEs} from "./twitch-managed-bot-command-activation";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
export const VIEWER_HISTORY_INDEX="EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='chatbot_reward_self_status_recent' AND tbl_name='chatbot_reward_redemptions' AND replace(replace(lower(sql),' ',''),char(10),'')='createindexchatbot_reward_self_status_recentonchatbot_reward_redemptions(site_id,platform,user_id,created_at_msdesc,redemption_iddesc)')";
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
export type ViewerHistoryAction={operation:"enable"|"revoke";expectedViewerGrantVersion:number;expectedHistoryVersion:number;requestId:string};
export function validViewerHistoryAction(v:unknown):v is ViewerHistoryAction{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==4||!Object.keys(v).every(k=>["operation","expectedViewerGrantVersion","expectedHistoryVersion","requestId"].includes(k)))return false;const a=v as ViewerHistoryAction;
 return integer(a.expectedViewerGrantVersion,1,100)&&integer(a.expectedHistoryVersion,0,19)&&typeof a.requestId==="string"&&UUID.test(a.requestId)&&(a.operation==="enable"?a.expectedHistoryVersion<=18:a.operation==="revoke"&&a.expectedHistoryVersion>=1);
}
const adminReady=(env:Env,siteId:string)=>managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled";
const objects=["twitch_viewer_history_grants","twitch_viewer_history_grants_insert_guard","twitch_viewer_history_grants_immutable_update","twitch_viewer_history_grants_immutable_delete"];
async function schemaReady(env:Env){try{const r=await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN (?,?,?,?)").bind(...objects).first<{n:number}>();return r?.n===objects.length;}catch{return false;}}
export async function viewerPrivateHistoryReady(env:Env):Promise<boolean>{
 if(env.TWITCH_VIEWER_AUTH_READY!=="enabled"||env.TWITCH_VIEWER_REWARD_HISTORY_READY!=="enabled")return false;
 try{return await schemaReady(env)&&!!await env.DB.prepare("SELECT 1 AS ready WHERE "+VIEWER_HISTORY_INDEX).first();}catch{return false;}
}
const latestViewer=(env:Env,siteId:string)=>env.DB.prepare("SELECT grant_version,state FROM twitch_viewer_auth_grants WHERE site_id=? ORDER BY grant_version DESC LIMIT 1").bind(siteId).first<{grant_version:number;state:string}>();
type Grant={history_version:number;state:"enabled"|"revoked";created_at_ms:number};
const latest=(env:Env,siteId:string,version:number)=>env.DB.prepare("SELECT history_version,state,created_at_ms FROM twitch_viewer_history_grants WHERE site_id=? AND viewer_grant_version=? ORDER BY history_version DESC LIMIT 1").bind(siteId,version).first<Grant>();
export async function currentViewerHistoryGrant(env:Env,scope:ViewerSessionScope,now=Date.now()):Promise<number|undefined>{
 if(!await viewerPrivateHistoryReady(env))return;
 try{const a=await currentViewerGrantActivation(env,scope.siteId,scope.origin,now);if(!a||a.grantVersion!==scope.grantVersion)return;const g=await latest(env,scope.siteId,scope.grantVersion);return g&&g.state==="enabled"&&integer(g.history_version,1,19)&&g.created_at_ms<=now?g.history_version:undefined;}catch{return;}
}
export async function readViewerHistoryAdmin(env:Env,siteId:string,origin:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!adminReady(env,siteId))return {code:"disabled"};try{
  if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
  const v=await latestViewer(env,siteId),g=v?await latest(env,siteId,v.grant_version):null,ready=await viewerPrivateHistoryReady(env),a=ready?await currentViewerGrantActivation(env,siteId,origin,now):undefined;
  if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};
  return {code:"ok",viewerGrantVersion:v?.grant_version??null,historyVersion:g?.history_version??0,state:g?.state??"none",canEnable:!!a&&a.grantVersion===v?.grant_version&&g?.state!=="enabled",current:!!a&&a.grantVersion===v?.grant_version&&g?.state==="enabled"};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateViewerHistoryGrant(env:Env,siteId:string,origin:string,actor:ManagedLifecycleActor,action:ViewerHistoryAction,now=Date.now()){
 if(!adminReady(env,siteId)||!validViewerHistoryAction(action)||!actor?.userId||!actor.sessionHash)return {code:"invalid"};try{
  if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
  const v=await latestViewer(env,siteId);if(!v||v.grant_version!==action.expectedViewerGrantVersion)return {code:"conflict"};
  const g=await latest(env,siteId,v.grant_version);if((g?.history_version??0)!==action.expectedHistoryVersion)return {code:"conflict"};
  const f=managedLifecycleRequestFence(env,siteId,actor,now),next=action.expectedHistoryVersion+1;let row:{history_version:number}|null;
  if(action.operation==="enable"){
   if(g?.state==="enabled"||!await viewerPrivateHistoryReady(env))return {code:"not_ready"};const cur=await currentViewerGrantActivation(env,siteId,origin,now);if(!cur||cur.grantVersion!==v.grant_version)return {code:"not_ready"};
   const af=managedModerationActivationCTEs(cur.activation,now);if(!af)return {code:"not_ready"};
   row=await env.DB.prepare("WITH "+af.ctes+",actor_ok AS MATERIALIZED(SELECT 1 WHERE "+f.sql+") INSERT INTO twitch_viewer_history_grants(site_id,viewer_grant_version,history_version,state,actor_id,request_id,created_at_ms) SELECT ?,?,?,'enabled',?,?,? WHERE COALESCE((SELECT max(history_version) FROM twitch_viewer_history_grants WHERE site_id=? AND viewer_grant_version=?),0)=? AND EXISTS(SELECT 1 FROM twitch_viewer_auth_grants vr WHERE vr.site_id=? AND vr.grant_version=? AND vr.state='enabled' AND vr.grant_version=(SELECT max(h.grant_version) FROM twitch_viewer_auth_grants h WHERE h.site_id=vr.site_id)) AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND EXISTS(SELECT 1 FROM actor_ok) AND "+VIEWER_HISTORY_INDEX+" ON CONFLICT DO NOTHING RETURNING history_version").bind(...af.values,...f.values,siteId,v.grant_version,next,actor.userId,action.requestId,now,siteId,v.grant_version,action.expectedHistoryVersion,siteId,v.grant_version).first<{history_version:number}>();
  }else{
   if(g?.state!=="enabled")return {code:"conflict"};row=await env.DB.prepare("INSERT INTO twitch_viewer_history_grants(site_id,viewer_grant_version,history_version,state,actor_id,request_id,created_at_ms) SELECT g.site_id,g.viewer_grant_version,g.history_version+1,'revoked',?,?,? FROM twitch_viewer_history_grants g WHERE g.site_id=? AND g.viewer_grant_version=? AND g.history_version=? AND g.state='enabled' AND g.history_version=(SELECT max(h.history_version) FROM twitch_viewer_history_grants h WHERE h.site_id=g.site_id AND h.viewer_grant_version=g.viewer_grant_version) AND "+f.sql+" ON CONFLICT DO NOTHING RETURNING history_version").bind(actor.userId,action.requestId,now,siteId,v.grant_version,action.expectedHistoryVersion,...f.values).first<{history_version:number}>();
  }
  if(row?.history_version!==next)return {code:"conflict"};return await readViewerHistoryAdmin(env,siteId,origin,actor,now);
 }catch{return {code:"storage_unavailable"};}
}
