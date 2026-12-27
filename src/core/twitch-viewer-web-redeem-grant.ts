/** WIP explicit creator consent for web redemption, distinct from own
 * identity/history and per-item public publication. */
import type {Env} from "../types/env";
import {currentViewerGrantActivation} from "./twitch-viewer-auth-grant";
import {currentViewerHistoryGrant} from "./twitch-viewer-history-grant";
import {viewerWebRedeemReady} from "./twitch-viewer-web-redeem";
import {managedLifecycleRequestFence,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {managedModerationActivationCTEs,managedCostCommandEpochOriginal} from "./twitch-managed-bot-command-activation";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
export type ViewerRedeemGrantAction={operation:"enable"|"revoke";expectedViewerGrantVersion:number;expectedHistoryVersion:number;expectedRedeemVersion:number;requestId:string};
export function validViewerRedeemGrantAction(v:unknown):v is ViewerRedeemGrantAction{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==5||!Object.keys(v).every(k=>["operation","expectedViewerGrantVersion","expectedHistoryVersion","expectedRedeemVersion","requestId"].includes(k)))return false;const a=v as ViewerRedeemGrantAction;
 return integer(a.expectedViewerGrantVersion,1,100)&&integer(a.expectedHistoryVersion,1,20)&&integer(a.expectedRedeemVersion,0,19)&&typeof a.requestId==="string"&&UUID.test(a.requestId)&&(a.operation==="enable"?a.expectedRedeemVersion<=18:a.operation==="revoke"&&a.expectedRedeemVersion>=1);
}
const adminReady=(env:Env,siteId:string)=>managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled";
const objects=["twitch_viewer_web_redeem_grants","twitch_viewer_web_redeem_grants_insert_guard","twitch_viewer_web_redeem_grants_immutable_update","twitch_viewer_web_redeem_grants_immutable_delete"];
async function schemaReady(env:Env){try{const r=await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN (?,?,?,?)").bind(...objects).first<{n:number}>();return r?.n===objects.length;}catch{return false;}}
const latestViewer=(env:Env,siteId:string)=>env.DB.prepare("SELECT grant_version,state FROM twitch_viewer_auth_grants WHERE site_id=? ORDER BY grant_version DESC LIMIT 1").bind(siteId).first<{grant_version:number;state:string}>();
const latestHistory=(env:Env,siteId:string,viewerVersion:number)=>env.DB.prepare("SELECT history_version,state FROM twitch_viewer_history_grants WHERE site_id=? AND viewer_grant_version=? ORDER BY history_version DESC LIMIT 1").bind(siteId,viewerVersion).first<{history_version:number;state:string}>();
type Grant={redeem_version:number;state:"enabled"|"revoked";created_at_ms:number};
const latest=(env:Env,siteId:string,viewerVersion:number,historyVersion:number)=>env.DB.prepare("SELECT redeem_version,state,created_at_ms FROM twitch_viewer_web_redeem_grants WHERE site_id=? AND viewer_grant_version=? AND history_version=? ORDER BY redeem_version DESC LIMIT 1").bind(siteId,viewerVersion,historyVersion).first<Grant>();
async function active(env:Env,siteId:string,origin:string,viewerVersion:number,historyVersion:number,now:number){
 if(!await viewerWebRedeemReady(env))return;
 const a=await currentViewerGrantActivation(env,siteId,origin,now);if(!a||a.grantVersion!==viewerVersion||!managedCostCommandEpochOriginal(a.activation)||await currentViewerHistoryGrant(env,{siteId,origin,grantVersion:viewerVersion},now)!==historyVersion)return;
 return a.activation;
}
export async function readViewerRedeemGrantAdmin(env:Env,siteId:string,origin:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!adminReady(env,siteId))return {code:"disabled"};try{
  if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
  const v=await latestViewer(env,siteId),h=v?await latestHistory(env,siteId,v.grant_version):null,g=v&&h?await latest(env,siteId,v.grant_version,h.history_version):null,a=v&&h?await active(env,siteId,origin,v.grant_version,h.history_version,now):undefined;
  if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};
  return {code:"ok",viewerGrantVersion:v?.grant_version??null,historyVersion:h?.history_version??null,redeemVersion:g?.redeem_version??0,state:g?.state??"none",canEnable:!!a&&g?.state!=="enabled",current:!!a&&g?.state==="enabled"};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateViewerRedeemGrant(env:Env,siteId:string,origin:string,actor:ManagedLifecycleActor,action:ViewerRedeemGrantAction,now=Date.now()){
 if(!adminReady(env,siteId)||!validViewerRedeemGrantAction(action)||!actor?.userId||!actor.sessionHash)return {code:"invalid"};try{
  if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
  const v=await latestViewer(env,siteId),h=v?await latestHistory(env,siteId,v.grant_version):null;if(!v||!h||v.grant_version!==action.expectedViewerGrantVersion||h.history_version!==action.expectedHistoryVersion)return {code:"conflict"};
  const g=await latest(env,siteId,v.grant_version,h.history_version);if((g?.redeem_version??0)!==action.expectedRedeemVersion)return {code:"conflict"};
  const f=managedLifecycleRequestFence(env,siteId,actor,now),next=action.expectedRedeemVersion+1;let row:{redeem_version:number}|null;
  if(action.operation==="enable"){
   const a=await active(env,siteId,origin,v.grant_version,h.history_version,now);if(!a||g?.state==="enabled")return {code:"not_ready"};
   const af=managedModerationActivationCTEs(a,now);if(!af)return {code:"not_ready"};
   row=await env.DB.prepare("WITH "+af.ctes+",actor_ok AS MATERIALIZED(SELECT 1 WHERE "+f.sql+") INSERT INTO twitch_viewer_web_redeem_grants(site_id,viewer_grant_version,history_version,redeem_version,state,actor_id,request_id,created_at_ms) SELECT ?,?,?,?,'enabled',?,?,? WHERE COALESCE((SELECT max(redeem_version) FROM twitch_viewer_web_redeem_grants WHERE site_id=? AND viewer_grant_version=? AND history_version=?),0)=? AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND EXISTS(SELECT 1 FROM actor_ok) ON CONFLICT DO NOTHING RETURNING redeem_version").bind(...af.values,...f.values,siteId,v.grant_version,h.history_version,next,actor.userId,action.requestId,now,siteId,v.grant_version,h.history_version,action.expectedRedeemVersion).first<{redeem_version:number}>();
  }else{
   if(g?.state!=="enabled")return {code:"conflict"};row=await env.DB.prepare("INSERT INTO twitch_viewer_web_redeem_grants(site_id,viewer_grant_version,history_version,redeem_version,state,actor_id,request_id,created_at_ms) SELECT g.site_id,g.viewer_grant_version,g.history_version,g.redeem_version+1,'revoked',?,?,? FROM twitch_viewer_web_redeem_grants g WHERE g.site_id=? AND g.viewer_grant_version=? AND g.history_version=? AND g.redeem_version=? AND g.state='enabled' AND g.redeem_version=(SELECT max(x.redeem_version) FROM twitch_viewer_web_redeem_grants x WHERE x.site_id=g.site_id AND x.viewer_grant_version=g.viewer_grant_version AND x.history_version=g.history_version) AND "+f.sql+" ON CONFLICT DO NOTHING RETURNING redeem_version").bind(actor.userId,action.requestId,now,siteId,v.grant_version,h.history_version,action.expectedRedeemVersion,...f.values).first<{redeem_version:number}>();
  }
  if(row?.redeem_version!==next)return {code:"conflict"};return await readViewerRedeemGrantAdmin(env,siteId,origin,actor,now);
 }catch{return {code:"storage_unavailable"};}
}
