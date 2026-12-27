/** Creator-only independent consent for short-lived Twitch viewer identity.
 * No viewer admin access, reward purchase, provider calls or session creation. */
import type {Env} from "../types/env";
import {rewardWebReady,readRewardWebPublic} from "./community-reward-web";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {readManagedCommandActivation,managedCommandBindingMatches,managedModerationActivationCTEs,type ManagedCommandActivation} from "./twitch-managed-bot-command-activation";
import {managedViewerRewardsReady} from "./twitch-managed-bot-viewer-rewards-capability";
import {managedLifecycleRequestFence,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {viewerOAuthConfig} from "./twitch-viewer-oauth";
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
export type ViewerGrantAction={operation:"enable";expectedGrantVersion:number;expectedActivationVersion:number;expectedActivationDraftRevision:number;requestId:string}|{operation:"revoke";expectedGrantVersion:number;requestId:string};
const exact=(v:object,keys:string[])=>Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k));
export function validViewerGrantAction(v:unknown):v is ViewerGrantAction{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;const a=v as ViewerGrantAction;
 if(!integer(a.expectedGrantVersion,0,99)||typeof a.requestId!=="string"||!UUID.test(a.requestId))return false;
 return a.operation==="enable"?a.expectedGrantVersion<=98&&exact(v,["operation","expectedGrantVersion","expectedActivationVersion","expectedActivationDraftRevision","requestId"])&&integer(a.expectedActivationVersion,1,Number.MAX_SAFE_INTEGER)&&integer(a.expectedActivationDraftRevision,1,Number.MAX_SAFE_INTEGER):a.operation==="revoke"&&a.expectedGrantVersion>=1&&exact(v,["operation","expectedGrantVersion","requestId"]);
}
const adminReady=(env:Env,siteId:string)=>managedTenantRuntimeAllowed(env,siteId)&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled";
const objects=["twitch_viewer_auth_grants","twitch_viewer_auth_grants_insert_guard","twitch_viewer_auth_grants_immutable_update","twitch_viewer_auth_grants_immutable_delete","twitch_viewer_oauth_attempts","twitch_viewer_oauth_attempt_site_time","twitch_viewer_oauth_attempt_time","twitch_viewer_web_sessions","twitch_viewer_web_session_expiry"];
async function schemaReady(env:Env){try{const r=await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN (?,?,?,?,?,?,?,?,?)").bind(...objects).first<{n:number}>();return r?.n===objects.length;}catch{return false;}}
function keyReady(env:Env){return typeof env.TWITCH_VIEWER_SESSION_KEY==="string"&&env.TWITCH_VIEWER_SESSION_KEY.length>=32&&env.TWITCH_VIEWER_SESSION_KEY.length<=512&&env.TWITCH_VIEWER_SESSION_KEY!==env.TWITCH_TOKEN_ENCRYPTION_KEY&&env.TWITCH_VIEWER_SESSION_KEY!==env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY;}
async function active(env:Env,siteId:string,origin:string,now:number){
 if(!rewardWebReady(env,siteId)||!keyReady(env)||!viewerOAuthConfig(env,origin)||!await managedViewerRewardsReady(env))return null;
 const a=await readManagedCommandActivation(env.DB,siteId,now);
 return a&&a.viewerRewards&&a.loyalty&&managedCommandBindingMatches(env,a.registration)&&a.registration.siteId===siteId?a:null;
}
type Grant={site_id:string;grant_version:number;state:"enabled"|"revoked";channel_connection_id:string;broadcaster_id:string;registration_attempt_id:string;registration_version:number;activation_version:number;activation_draft_revision:number;created_at_ms:number};
const cols="site_id,grant_version,state,channel_connection_id,broadcaster_id,registration_attempt_id,registration_version,activation_version,activation_draft_revision,created_at_ms";
const latest="SELECT "+cols+" FROM twitch_viewer_auth_grants WHERE site_id=? ORDER BY grant_version DESC LIMIT 1";
const matches=(g:Grant|null,a:ManagedCommandActivation,now:number)=>!!g&&g.state==="enabled"&&g.site_id===a.registration.siteId&&g.channel_connection_id===a.registration.channelConnectionId&&g.broadcaster_id===a.registration.channelUserId&&g.registration_attempt_id===a.registration.attemptId&&g.registration_version===a.registration.version&&g.activation_version===a.activationVersion&&g.activation_draft_revision===a.draftRevision&&g.created_at_ms<=now&&integer(g.grant_version,1,100);
const summary=(g:Grant|null,a:ManagedCommandActivation|null,now:number)=>({grantVersion:g?.grant_version??0,state:g?.state??"none",current:!!a&&matches(g,a,now),enable:a?{activationVersion:a.activationVersion,activationDraftRevision:a.draftRevision}:null});
export async function readViewerGrantAdmin(env:Env,siteId:string,origin:string,actor:ManagedLifecycleActor,now=Date.now()){
 if(!adminReady(env,siteId))return {code:"disabled"};
 try{if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
  const g=await env.DB.prepare(latest).bind(siteId).first<Grant>(),candidate=await active(env,siteId,origin,now),a=candidate&&(await readRewardWebPublic(env,siteId,now))?.length?candidate:null;
  if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};
  return {code:"ok",...summary(g,a,now)};
 }catch{return {code:"storage_unavailable"};}
}
export async function mutateViewerGrant(env:Env,siteId:string,origin:string,actor:ManagedLifecycleActor,action:ViewerGrantAction,now=Date.now()){
 if(!adminReady(env,siteId)||!validViewerGrantAction(action)||!actor?.userId||!actor.sessionHash)return {code:"invalid"};
 try{if(!await managedLifecycleReadAllowed(env,siteId,actor,now))return {code:"authorization_changed"};if(!await schemaReady(env))return {code:"schema_unavailable"};
  const g=await env.DB.prepare(latest).bind(siteId).first<Grant>();
  if((g?.grant_version??0)!==action.expectedGrantVersion)return {code:"conflict"};
  const f=managedLifecycleRequestFence(env,siteId,actor,now),next=action.expectedGrantVersion+1;let row:{grant_version:number}|null;
  if(action.operation==="enable"){
   const a=await active(env,siteId,origin,now);if(!a||matches(g,a,now)||a.activationVersion!==action.expectedActivationVersion||a.draftRevision!==action.expectedActivationDraftRevision||!(await readRewardWebPublic(env,siteId,now))?.length)return {code:"not_ready"};
   const af=managedModerationActivationCTEs(a,now);if(!af)return {code:"not_ready"};const r=a.registration;
   row=await env.DB.prepare("WITH "+af.ctes+",actor_ok AS MATERIALIZED(SELECT 1 WHERE "+f.sql+") INSERT INTO twitch_viewer_auth_grants(site_id,grant_version,state,channel_connection_id,broadcaster_id,registration_attempt_id,registration_version,activation_version,activation_draft_revision,actor_id,request_id,created_at_ms) SELECT ?,?,'enabled',?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT max(grant_version) FROM twitch_viewer_auth_grants WHERE site_id=?),0)=? AND EXISTS(SELECT 1 FROM moderation_exact) AND EXISTS(SELECT 1 FROM moderation_live) AND EXISTS(SELECT 1 FROM actor_ok) ON CONFLICT DO NOTHING RETURNING grant_version").bind(...af.values,...f.values,siteId,next,r.channelConnectionId,r.channelUserId,r.attemptId,r.version,a.activationVersion,a.draftRevision,actor.userId,action.requestId,now,siteId,action.expectedGrantVersion).first<{grant_version:number}>();
  }else{
   if(!g||g.state!=="enabled")return {code:"conflict"};
   row=await env.DB.prepare("INSERT INTO twitch_viewer_auth_grants(site_id,grant_version,state,channel_connection_id,broadcaster_id,registration_attempt_id,registration_version,activation_version,activation_draft_revision,actor_id,request_id,created_at_ms) SELECT site_id,grant_version+1,'revoked',channel_connection_id,broadcaster_id,registration_attempt_id,registration_version,activation_version,activation_draft_revision,?,?,? FROM twitch_viewer_auth_grants g WHERE site_id=? AND grant_version=? AND state='enabled' AND grant_version=(SELECT max(h.grant_version) FROM twitch_viewer_auth_grants h WHERE h.site_id=g.site_id) AND "+f.sql+" ON CONFLICT DO NOTHING RETURNING grant_version").bind(actor.userId,action.requestId,now,siteId,action.expectedGrantVersion,...f.values).first<{grant_version:number}>();
  }
  if(row?.grant_version!==next)return {code:"conflict"};return await readViewerGrantAdmin(env,siteId,origin,actor,now);
 }catch{return {code:"storage_unavailable"};}
}
/** Future viewer route must additionally verify the exact host/hosted slug.
 * Revocation, new managed release/connection, no published rewards, missing
 * configuration, or disabled gate all invalidate existing sessions. */
export async function currentViewerGrantActivation(env:Env,siteId:string,origin:string,now=Date.now()):Promise<{grantVersion:number;activation:ManagedCommandActivation}|undefined>{
 try{const a=await active(env,siteId,origin,now);if(!a||!await schemaReady(env)||!(await readRewardWebPublic(env,siteId,now))?.length)return;
  const g=await env.DB.prepare(latest).bind(siteId).first<Grant>();return matches(g,a,now)?{grantVersion:g!.grant_version,activation:a}:undefined;
 }catch{return;}
}
export async function currentViewerGrant(env:Env,siteId:string,origin:string,now=Date.now()):Promise<number|undefined>{
 return (await currentViewerGrantActivation(env,siteId,origin,now))?.grantVersion;
}
