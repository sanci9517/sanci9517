/** Platform-only first authorization and explicit recovery, deliberately not an activation or a
 * tenant consent flow. Requires reviewed 0055/0056 and explicit operator setup.
 * https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/
 */
import type { Env } from "../types/env.ts";
import { hashTwitchOAuthState,encryptTwitchToken,decryptTwitchToken } from "./twitch-crypto.ts";
import { TWITCH_BOT_MODERATION_SCOPES } from "./twitch-chatbot-oauth.ts";
import { prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant,inspectManagedBotGrantProfile,inspectManagedBotRefreshQuarantine,type ManagedBotGrantRow } from "./twitch-managed-bot-renewal.ts";
import { managedBotGrantProfileScopes,isManagedBotGrantProfile,type ManagedBotGrantProfile } from "./twitch-managed-bot-credentials.ts";
import {managedLifecycleRequestFence,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "./twitch-managed-bot-admin-authorization";
import {DEFAULT_SITE_ID} from "./site-context";
import { auditStatement } from "./audit.ts";
import { createManagedBotOperatorGrantStore } from "./twitch-managed-bot-operator-store.ts";
export const MANAGED_OPERATOR_CALLBACK="/api/integrations/twitch/managed-bot/operator/callback";
export const MANAGED_OPERATOR_CONNECT="/api/admin/managed-bot-operator/connect";
export type OperatorEnv=Env & {
  TWITCH_MANAGED_BOT_OPERATOR_USER_ID?:string;
  TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI?:string;
  TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY?:string;
};
type Config={actor:string;redirect:string;origin:string;client:string;secret:string;bot:string;key:string};
const ID=/^[A-Za-z0-9_-]{1,128}$/u, STATE=/^[A-Za-z0-9_-]{43}$/u, CODE=/^[A-Za-z0-9_.~-]{1,2048}$/u;
const TTL=600000, TABLE="twitch_managed_bot_operator_oauth";
function operatorStagedConfig(env:OperatorEnv):Config|null{
  const actor=env.TWITCH_MANAGED_BOT_OPERATOR_USER_ID, redirect=env.TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI;
  const client=env.TWITCH_CLIENT_ID,secret=env.TWITCH_CLIENT_SECRET,bot=env.TWITCH_MANAGED_BOT_USER_ID,key=env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY;
  if(env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE!=="d1"||
    !actor||!ID.test(actor)||!redirect||redirect.length>2048||!client||!ID.test(client)||!secret||!CODE.test(secret)||!bot||!/^\d{1,32}$/u.test(bot)||!key||key.length<32||key.length>2048)return null;
  try{
    const url=new URL(redirect);
    if(url.protocol!=="https:"||url.username||url.password||url.pathname!==MANAGED_OPERATOR_CALLBACK||redirect!==url.origin+MANAGED_OPERATOR_CALLBACK)return null;
    return {actor,redirect,origin:url.origin,client,secret,bot,key};
  }catch{return null;}
}
/** Presentation-only metadata. It grants no OAuth, storage or runtime capability. */
export function operatorSetupDetails(env:OperatorEnv):Readonly<{actor:string;origin:string;botUserId:string;redirectUri:string}>|null{
  const c=operatorStagedConfig(env);
  return c?Object.freeze({actor:c.actor,origin:c.origin,botUserId:c.bot,redirectUri:c.redirect}):null;
}
export function operatorOAuthConfig(env:OperatorEnv):Config|null{
  if(env.TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY!=="enabled"||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return null;
  return operatorStagedConfig(env);
}
const random=()=>{const bytes=crypto.getRandomValues(new Uint8Array(32));return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");};
// Only internal/test helper calls may omit the initiating browser proof.
// HTTP attempts use a different namespace and exact session-bound key;
// old unbound attempts cannot be completed by an arbitrary logged-in browser.
const stateKey=(c:Config,hash:string,actor?:ManagedLifecycleActor)=>JSON.stringify(actor?["managed-twitch-bot-operator-oauth/v3",c.key,c.actor,c.redirect,c.client,c.bot,hash,actor.sessionHash]:["managed-twitch-bot-operator-oauth/v2",c.key,c.actor,c.redirect,c.client,c.bot,hash]);
const authFence=(env:OperatorEnv,actor:ManagedLifecycleActor|undefined,now:number)=>actor?managedLifecycleRequestFence(env,DEFAULT_SITE_ID,actor,now):{sql:"1=1",values:[] as string[]};
const authorized=(env:OperatorEnv,actor:ManagedLifecycleActor|undefined,now:number)=>actor?managedLifecycleReadAllowed(env,DEFAULT_SITE_ID,actor,now):Promise.resolve(true);
const validNow=(now:number)=>Number.isSafeInteger(now)&&now>=0&&now<=Number.MAX_SAFE_INTEGER-TTL;
export type ManagedOperatorOAuthMode="initial"|"reauthorize"|"enable_moderation"|"disable_moderation";
export type ManagedOperatorState="missing"|"ready"|"validation_due"|"reauthorization_required"|"uncertain"|"refreshing"|"configuration_mismatch";
function matchesConfiguration(c:Config,row:ManagedBotGrantRow):boolean{return row.clientId===c.client&&row.botUserId===c.bot;}
const recoverable=(row:ManagedBotGrantRow)=>row.status==="uncertain"||row.status==="reauthorization_required";
const profileChange=(mode:ManagedOperatorOAuthMode)=>mode==="enable_moderation"||mode==="disable_moderation";
const modeValid=(mode:unknown):mode is ManagedOperatorOAuthMode=>mode==="initial"||mode==="reauthorize"||mode==="enable_moderation"||mode==="disable_moderation";
const priorEligible=(row:ManagedBotGrantRow,now:number)=>row.status!=="refreshing"&&now>=row.verifiedAt&&row.revision<Number.MAX_SAFE_INTEGER&&row.generation<Number.MAX_SAFE_INTEGER;
const targetProfile=(mode:ManagedOperatorOAuthMode,profile:ManagedBotGrantProfile|null):ManagedBotGrantProfile|null=>mode==="initial"?"chat":mode==="reauthorize"?profile:mode==="enable_moderation"&&profile!=="moderation"?"moderation":mode==="disable_moderation"&&profile==="moderation"?"chat":null;
type Attempt={verifier:string;mode:ManagedOperatorOAuthMode;profile:ManagedBotGrantProfile;revision:number|null;generation:number|null;fingerprint:string|null};
const rowFingerprint=(r:ManagedBotGrantRow)=>hashTwitchOAuthState(JSON.stringify([r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv]));
function parseAttempt(value:string):Attempt|null{
  try{
    const p=JSON.parse(value);
    if(!p||typeof p!=="object"||Array.isArray(p)||typeof p.verifier!=="string"||!STATE.test(p.verifier))return null;
    // A pre-upgrade in-flight attempt contained no profile and requested
    // exactly chat scopes. Retain compatibility, never elevate that attempt.
    if(!modeValid(p.mode)||p.profile===undefined&&profileChange(p.mode)||p.profile!==undefined&&!isManagedBotGrantProfile(p.profile))return null;
    const profile=p.profile??"chat";
    if(p.mode==="initial"&&profile!=="chat"||p.mode==="enable_moderation"&&profile!=="moderation"||p.mode==="disable_moderation"&&profile!=="chat")return null;
    if((p.mode==="initial"||p.mode==="enable_moderation")&&p.revision===null&&p.generation===null&&p.fingerprint===null)return {...p,profile};
    if(p.mode!=="initial"&&Number.isSafeInteger(p.revision)&&Number.isSafeInteger(p.generation)&&p.generation>0&&p.revision>=p.generation&&typeof p.fingerprint==="string"&&STATE.test(p.fingerprint))return {...p,profile};
  }catch{/* malformed sealed attempt */}
  return null;
}
async function matchesAttempt(env:OperatorEnv,c:Config,p:Attempt,row:ManagedBotGrantRow|null,now:number):Promise<boolean>{
  if(p.revision===null)return row===null&&(p.mode==="initial"||p.mode==="enable_moderation");
  if(!row||!priorEligible(row,now)||!matchesConfiguration(c,row)||row.revision!==p.revision||row.generation!==p.generation||await rowFingerprint(row)!==p.fingerprint||p.mode==="reauthorize"&&!recoverable(row))return false;
  const {profile}=await inspectManagedBotGrantProfile(env,row,now);
  return profile!==null&&targetProfile(p.mode,profile)===p.profile;
}
export async function readManagedOperatorState(env:OperatorEnv,now=Date.now()):Promise<{configured:boolean;state:ManagedOperatorState;maintenanceEnabled:boolean;
 grantProfile:ManagedBotGrantProfile|null;moderationGrantReady:boolean;canEnableModeration:boolean;canDisableModeration:boolean;moderationRequiredScopes:readonly string[];refreshQuarantineProof?:string}>{
  const c=operatorOAuthConfig(env);if(!c||!validNow(now))throw Error("MANAGED_OPERATOR_UNAVAILABLE");
  const row=await createManagedBotOperatorGrantStore(env.DB).read();
  const {profile,ready}=await inspectManagedBotGrantProfile(env,row,now);
  const state:ManagedOperatorState=!row?"missing":!matchesConfiguration(c,row)||profile===null?"configuration_mismatch":row.status!=="ready"?row.status:!ready?"validation_due":"ready";
  const canChange=!!row&&profile!==null&&matchesConfiguration(c,row)&&priorEligible(row,now);
  const canQuarantine=state==="refreshing"&&row&&await inspectManagedBotRefreshQuarantine(env,row,now)!==null;
  return {configured:!!row,state,...(canQuarantine?{refreshQuarantineProof:await rowFingerprint(row)}:{}),maintenanceEnabled:env.TWITCH_MANAGED_BOT_MAINTENANCE_READY==="enabled",grantProfile:profile,moderationGrantReady:ready&&profile==="moderation",
    canEnableModeration:!row||canChange&&profile==="chat",canDisableModeration:canChange&&profile==="moderation",moderationRequiredScopes:[...TWITCH_BOT_MODERATION_SCOPES]};
}
/** Operator-only explicit abandonment of an exact old/expired refresh claim.
 * Audit intent before the CAS; no request to Twitch and no credential reuse.
 * A concurrent real completion wins or loses the exact CAS without replay. */
export async function quarantineManagedOperatorRefresh(env:OperatorEnv,actor:string,proof:string,now=Date.now(),session?:ManagedLifecycleActor):Promise<{code:"quarantined"|"recovery_not_allowed"|"unavailable"}>{
  const c=operatorOAuthConfig(env);
  if(!c||actor!==c.actor||session&&session.userId!==actor||!STATE.test(proof)||!validNow(now))return {code:"unavailable"};
  const started=Date.now(),actualNow=()=>session?now+Math.max(0,Date.now()-started):now;
  try{
    const store=createManagedBotOperatorGrantStore(env.DB,()=>authFence(env,session,actualNow())),row=await store.read();
    if(!row||!matchesConfiguration(c,row)||await rowFingerprint(row)!==proof)return {code:"recovery_not_allowed"};
    const kind=await inspectManagedBotRefreshQuarantine(env,row,now);
    if(!kind)return {code:"recovery_not_allowed"};
    const action="integration.twitch.managed_bot.refresh_quarantine_requested",metadata={generation:row.generation,revision:row.revision,kind};
    const authorization=authFence(env,session,actualNow());
    const logged=await (session?env.DB.prepare("INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE "+authorization.sql)
      .bind(crypto.randomUUID(),actor,action,"managed_bot_operator","platform",JSON.stringify(metadata),...authorization.values):auditStatement(env,actor,action,"managed_bot_operator","platform",metadata)).run();
    if(!logged.success||logged.meta.changes!==1)return {code:"unavailable"};
    return {code:await store.compareAndSwapExact(row,Object.freeze({...row,revision:row.revision+1,status:"uncertain"}))?"quarantined":"recovery_not_allowed"};
  }catch{return {code:"unavailable"};}
}
export type StartResult={code:"authorization_required";authorizeUrl:string}|{code:"unavailable"|"already_configured"|"attempt_pending"|"recovery_not_allowed"|"profile_change_not_allowed"};
export async function beginManagedOperatorOAuth(env:OperatorEnv,actor:string,now=Date.now(),mode:ManagedOperatorOAuthMode="initial",session?:ManagedLifecycleActor):Promise<StartResult>{
  const c=operatorOAuthConfig(env);
  if(!c||actor!==c.actor||session&&session.userId!==actor||!validNow(now)||!modeValid(mode))return {code:"unavailable"};
  const started=Date.now(),actualNow=()=>session?now+Math.max(0,Date.now()-started):now;
  try{
    const store=createManagedBotOperatorGrantStore(env.DB),previous=await store.read();
    if(mode==="initial"&&previous)return {code:"already_configured"};
    if(mode==="reauthorize"&&(!previous||!recoverable(previous)||!matchesConfiguration(c,previous)||!priorEligible(previous,now)))return {code:"recovery_not_allowed"};
    const current=(await inspectManagedBotGrantProfile(env,previous,now)).profile;
    const profile=targetProfile(mode,current);
    if(!profile||previous&&current===null){return {code:profileChange(mode)?"profile_change_not_allowed":"recovery_not_allowed"};}
    if(profileChange(mode)&&previous&&(!matchesConfiguration(c,previous)||!priorEligible(previous,now)))return {code:"profile_change_not_allowed"};
    const state=random(),verifier=random(),hash=await hashTwitchOAuthState(state),challenge=await hashTwitchOAuthState(verifier);
    const attempt:Attempt={verifier,mode,profile,revision:previous?.revision??null,generation:previous?.generation??null,fingerprint:previous?await rowFingerprint(previous):null};
    const sealed=await encryptTwitchToken(stateKey(c,hash,session),JSON.stringify(attempt));
    // Reserve the exact prior row. Ready grants may be replaced only for an
    // explicit profile change; recovery still requires a frozen failed grant.
    // A refreshing lock is never taken over, and old refresh tokens never used.
    const predicate=!previous?"NOT EXISTS (SELECT 1 FROM twitch_managed_bot_operator_grant WHERE id=1)":
      `EXISTS (SELECT 1 FROM twitch_managed_bot_operator_grant WHERE id=1 AND revision=? AND generation=? AND client_id=? AND bot_user_id=? AND status IN (${profileChange(mode)?"'ready','uncertain','reauthorization_required'":"'uncertain','reauthorization_required'"}) AND status=? AND verified_at=? AND expires_at=? AND next_validation_due_at=? AND ciphertext=? AND iv=?)`;
    const authorization=authFence(env,session,actualNow());
    const r=await env.DB.prepare(`INSERT INTO ${TABLE}(id,state_hash,actor_id,redirect_uri,ciphertext,iv,issued_at,expires_at,consumed_at)
      SELECT 1,?,?,?,?,?,?,?,NULL WHERE ${predicate} AND (${authorization.sql})
      ON CONFLICT(id) DO UPDATE SET state_hash=excluded.state_hash,actor_id=excluded.actor_id,redirect_uri=excluded.redirect_uri,ciphertext=excluded.ciphertext,iv=excluded.iv,issued_at=excluded.issued_at,expires_at=excluded.expires_at,consumed_at=NULL
      WHERE ${TABLE}.expires_at<=excluded.issued_at`).bind(hash,c.actor,c.redirect,sealed.ciphertext,sealed.iv,now,now+TTL,...(previous?[previous.revision,previous.generation,c.client,c.bot,previous.status,previous.verifiedAt,previous.expiresAt,previous.nextValidationDueAt,previous.ciphertext,previous.iv]:[]),...authorization.values).run();
    if(!r.success)return {code:"unavailable"};
    if(r.meta.changes!==1)return {code:"attempt_pending"};
    const query=new URLSearchParams({client_id:c.client,redirect_uri:c.redirect,response_type:"code",scope:managedBotGrantProfileScopes(profile).join(" "),state,code_challenge:challenge,code_challenge_method:"S256",force_verify:"true"});
    return {code:"authorization_required",authorizeUrl:"https://id.twitch.tv/oauth2/authorize?"+query};
  }catch{return {code:"unavailable"};}
}
async function readTokenResponse(r:Response):Promise<{access_token:string;refresh_token:string}|null>{
  if(r.status!==200||!r.body){void r.body?.cancel().catch(()=>undefined);return null;}
  const reader=r.body.getReader(),bytes=new Uint8Array(16384);let len=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-len){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,len);len+=value.length;}
    const v=JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,len)));
    if(!v||typeof v!=="object"||Array.isArray(v)||typeof v.access_token!=="string"||typeof v.refresh_token!=="string"||typeof v.token_type!=="string"||v.token_type.toLowerCase()!=="bearer")return null;
    return v;
  }catch{return null;}finally{reader.releaseLock();}
}
export async function completeManagedOperatorOAuth(env:OperatorEnv,actor:string,state:string,code:string,fetcher:typeof fetch=fetch,now=Date.now(),session?:ManagedLifecycleActor):Promise<"configured"|"failed">{
  const c=operatorOAuthConfig(env);
  if(!c||actor!==c.actor||session&&session.userId!==actor||!validNow(now)||!STATE.test(state)||!CODE.test(code))return "failed";
  const started=Date.now(),actualNow=()=>session?now+Math.max(0,Date.now()-started):now;
  try{
    const store=createManagedBotOperatorGrantStore(env.DB,()=>authFence(env,session,actualNow()));
    const hash=await hashTwitchOAuthState(state);
    // Reject a callback from another session before consuming the attempt.
    // Only the encrypted verifier for the exact initiating browser can be
    // opened; an expired or revoked session cannot claim it either.
    let candidate:{ciphertext:string;iv:string}|null=null,attempt:Attempt|null=null;
    if(session){
      candidate=await env.DB.prepare(`SELECT ciphertext,iv FROM ${TABLE} WHERE id=1 AND state_hash=? AND actor_id=? AND redirect_uri=? AND consumed_at IS NULL AND issued_at<=? AND expires_at>?`).bind(hash,actor,c.redirect,now,actualNow()).first<{ciphertext:string;iv:string}>();
      if(!candidate)return "failed";
      attempt=parseAttempt(await decryptTwitchToken(stateKey(c,hash,session),candidate.ciphertext,candidate.iv));if(!attempt)return "failed";
    }
    const authorization=authFence(env,session,actualNow());
    // Atomic single-use claim, before contacting Twitch. No retry on failure.
    const row=await env.DB.prepare(`UPDATE ${TABLE} SET consumed_at=? WHERE id=1 AND state_hash=? AND actor_id=? AND redirect_uri=? AND consumed_at IS NULL AND issued_at<=? AND expires_at>? ${candidate?"AND ciphertext=? AND iv=?":""} AND (${authorization.sql}) RETURNING ciphertext,iv`).bind(now,hash,actor,c.redirect,now,actualNow(),...(candidate?[candidate.ciphertext,candidate.iv]:[]),...authorization.values).first<{ciphertext:string;iv:string}>();
    if(!row)return "failed";
    if(!attempt)attempt=parseAttempt(await decryptTwitchToken(stateKey(c,hash,session),row.ciphertext,row.iv));
    const previous=await store.read();if(!attempt||!await matchesAttempt(env,c,attempt,previous,now)||!await authorized(env,session,actualNow()))return "failed";
    const body=new URLSearchParams({client_id:c.client,client_secret:c.secret,code,grant_type:"authorization_code",redirect_uri:c.redirect,code_verifier:attempt.verifier});
    const response=await fetcher("https://id.twitch.tv/oauth2/token",{method:"POST",body,redirect:"manual",signal:AbortSignal.timeout(4000)});
    const pair=await readTokenResponse(response);
    if(!pair||!await authorized(env,session,actualNow()))return "failed";
    const prepared=previous?await prepareReplacementManagedBotGrant(env,previous,pair.access_token,pair.refresh_token,fetcher,now,attempt.profile):await prepareInitialManagedBotGrant(env,pair.access_token,pair.refresh_token,fetcher,now,attempt.profile);
    if(prepared.code!=="prepared"||!await authorized(env,session,actualNow()))return "failed";
    return (previous?await store.compareAndSwapExact(previous,prepared.row):await store.compareAndSwap(null,prepared.row))?"configured":"failed";
  }catch{return "failed";}
}
