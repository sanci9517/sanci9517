/** Server-internal managed registration proof assembly, no provider writes,
 * D1 writes or runtime activation. Caller must authorize the site admin and
 * atomically reserve/submit with the registration store before any effect.
 * The callback comes exclusively from the operator-configured binding.
 */
import type { Env } from "../types/env.ts";
import { decryptTwitchToken } from "./twitch-crypto.ts";
import { TWITCH_BOT_EVENTSUB_CALLBACK_PATH } from "./twitch-chatbot-oauth.ts";
import { TWITCH_MODERATOR_MANAGE_SCOPE,TWITCH_MODERATOR_READ_SCOPE } from "./twitch-channel-roles.ts";
import { TWITCH_CHATBOT_CHANNEL_SCOPE } from "./twitch-chatbot-sender.ts";
import { createManagedBotOperatorGrantStore } from "./twitch-managed-bot-operator-store.ts";
import { verifyStoredManagedBotGrant } from "./twitch-managed-bot-renewal.ts";
import type { ManagedRegistrationSnapshot, ManagedRegistrationGrant } from "./twitch-managed-bot-registration.ts";

import {FOLLOW_AGE_SCOPE} from "./chatbot-followage";
import {MANAGED_PROVIDER_SOURCE_SCOPE,type ManagedProviderEventType,managedProviderTypeReady} from "./managed-provider-source-policy";
export type ManagedRegistrationPreflightEnv = Pick<Env,"DB"|"TWITCH_CLIENT_ID"|"TWITCH_CLIENT_SECRET"|"TWITCH_TOKEN_ENCRYPTION_KEY"|"TWITCH_MANAGED_BOT_ENABLED"|"TWITCH_MANAGED_BOT_SCHEMA_READY"|"TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE"|"TWITCH_MANAGED_BOT_USER_ID"|"TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY"> & {
  TWITCH_MANAGED_BOT_REGISTRATION_READY?:string;
  TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL?:string;
  TWITCH_MANAGED_PROVIDER_SOURCE_READY?:string;
  TWITCH_MANAGED_PROVIDER_RAID_READY?:string;
};
type FailureCode="disabled"|"configuration_invalid"|"channel_disconnected"|"channel_conflict"|"channel_grant_invalid"|"operator_grant_invalid"|"provider_unavailable"|"storage_unavailable"|"connection_changed";
export type ManagedRegistrationPreflightResult = Readonly<{ok:false;code:FailureCode}> | Readonly<{ok:true;active:false;snapshot:ManagedRegistrationSnapshot;grant:ManagedRegistrationGrant}>;
const failure=(code:FailureCode):ManagedRegistrationPreflightResult=>Object.freeze({ok:false,code});
const SITE=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^\d{1,32}$/u,EPOCH=/^[0-9a-f]{32}$/u;
const TOKEN=/^[A-Za-z0-9_.~-]{1,2048}$/u,LOGIN=/^[A-Za-z0-9_]{1,25}$/u,SCOPE=/^[a-z][a-z0-9_:.-]{1,100}$/u,B64=/^[A-Za-z0-9_-]+$/u;
const MAX_TTL_SECONDS=365*24*60*60,MAX_JSON=16*1024,MIN_VALID=60000,PROOF_TTL=60000;
type CredentialRow=Readonly<{
  connectionId:string;channelUserId:string;generation:string;status:string;conflict:number;
  scopesJson:string;expiresAt:string;ciphertext:string;iv:string;refreshLock:string|null;
}>;
const id=(v:unknown,re:RegExp):v is string=>typeof v==="string"&&re.test(v);
const clock=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER-MAX_TTL_SECONDS*1000;
function callback(value:unknown):value is string {
  if(typeof value!=="string"||value.length>2048)return false;
  try{const u=new URL(value);return u.protocol==="https:"&&u.pathname===TWITCH_BOT_EVENTSUB_CALLBACK_PATH&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.toString()===value;}catch{return false;}
}
function scopes(value:unknown):string[]|null {
  if(!Array.isArray(value)||value.length>256||!Array.from(value).every(s=>id(s,SCOPE)))return null;
  return Array.from(new Set<string>(value)).sort();
}
function localScopes(value:unknown):string[]|null {
  if(typeof value!=="string"||value.length>32768)return null;
  try{return scopes(JSON.parse(value));}catch{return null;}
}
function expiry(value:unknown):number {
  if(typeof value!=="string"||value.length>64)return NaN;
  // Match SQLite strftime's supported UTC formats and avoid local timezone.
  if(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(value))return Date.parse(value.replace(" ","T")+"Z");
  if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u.test(value))return Date.parse(value);
  return NaN;
}
// Read the connection, credential and reciprocal legacy fence in one
// site-scoped snapshot. This replaces two sequential D1 reads per snapshot.
async function readChannelCredential(env:ManagedRegistrationPreflightEnv,siteId:string):Promise<CredentialRow|null>{
  return env.DB.prepare(`SELECT t.id AS connectionId,t.broadcaster_id AS channelUserId,g.generation,t.status,
    CASE WHEN EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=t.site_id AND b.status<>'revoked')
    OR EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=t.site_id) THEN 1 ELSE 0 END AS conflict,
    t.scopes_json AS scopesJson,t.access_token_expires_at AS expiresAt,t.access_token_ciphertext AS ciphertext,
    t.access_token_iv AS iv,t.refresh_lock_token AS refreshLock
    FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
    WHERE t.site_id=? AND EXISTS(SELECT 1 FROM sites WHERE id=t.site_id AND status='active')`).bind(siteId).first<CredentialRow>();
}
function validTenant(r:CredentialRow,now:number):boolean {
  return r.status==="connected"&&r.refreshLock===null&&localScopes(r.scopesJson)?.includes(TWITCH_CHATBOT_CHANNEL_SCOPE)===true&&
    expiry(r.expiresAt)>now+MIN_VALID&&typeof r.ciphertext==="string"&&r.ciphertext.length>0&&r.ciphertext.length<=4096&&B64.test(r.ciphertext)&&
    typeof r.iv==="string"&&r.iv.length===16&&B64.test(r.iv);
}
function rowEquals(a:CredentialRow,b:CredentialRow):boolean {
  return a.connectionId===b.connectionId&&a.channelUserId===b.channelUserId&&a.generation===b.generation&&a.status===b.status&&a.conflict===b.conflict&&
    a.scopesJson===b.scopesJson&&a.expiresAt===b.expiresAt&&a.ciphertext===b.ciphertext&&a.iv===b.iv&&a.refreshLock===b.refreshLock;
}
async function boundedJSON(response:Response):Promise<unknown>{
  const size=response.headers.get("content-length");
  if(size!==null&&(!/^\d{1,6}$/u.test(size)||Number(size)>MAX_JSON)){void response.body?.cancel().catch(()=>undefined);throw Error("INVALID_RESPONSE");}
  if(!response.body)throw Error("INVALID_RESPONSE");
  const reader=response.body.getReader(),data=new Uint8Array(MAX_JSON);let length=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(length+value.length>MAX_JSON){void reader.cancel().catch(()=>undefined);throw Error("INVALID_RESPONSE");}data.set(value,length);length+=value.length;}}
  finally{reader.releaseLock();}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(data.subarray(0,length)));
}
type TenantValidation={code:"verified";scopes:readonly string[];roleScopes:readonly string[];followerScope:boolean;sourceScope:boolean;expiresAt:number}|{code:"channel_grant_invalid"|"provider_unavailable"};
async function validateTenant(token:string,clientId:string,channelId:string,fetcher:typeof fetch,now:number,sourceScope?:string):Promise<TenantValidation>{
  if(!TOKEN.test(token))return {code:"channel_grant_invalid"};
  try{
    const response=await fetcher("https://id.twitch.tv/oauth2/validate",{method:"GET",headers:{Authorization:`OAuth ${token}`},redirect:"manual",signal:AbortSignal.timeout(4000)});
    if(response.status!==200){void response.body?.cancel().catch(()=>undefined);return {code:response.status===401||response.status===403?"channel_grant_invalid":"provider_unavailable"};}
    const raw=await boundedJSON(response);
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return {code:"provider_unavailable"};
    const p=raw as Record<string,unknown>,grants=scopes(p.scopes);
    if(p.client_id!==clientId||p.user_id!==channelId||!id(p.login,LOGIN)||!grants?.includes(TWITCH_CHATBOT_CHANNEL_SCOPE)||
      typeof p.expires_in!=="number"||!Number.isSafeInteger(p.expires_in)||p.expires_in<=60||p.expires_in>MAX_TTL_SECONDS)return {code:"channel_grant_invalid"};
    // Only the relevant granted scope goes into this registration proof;
    // unrelated channel permissions are not required or copied.
    return {code:"verified",scopes:Object.freeze([TWITCH_CHATBOT_CHANNEL_SCOPE]),roleScopes:Object.freeze(grants.filter(s=>s===TWITCH_MODERATOR_MANAGE_SCOPE||s===TWITCH_MODERATOR_READ_SCOPE)),followerScope:grants.includes(FOLLOW_AGE_SCOPE),sourceScope:sourceScope===""||sourceScope!==undefined&&grants.includes(sourceScope),expiresAt:now+p.expires_in*1000};
  }catch{return {code:"provider_unavailable"};}
}
/** Snapshot + short-lived provider proof for the current trusted generations.
 * Both operator and broadcaster token checks are independent fixed GETs.
 * No browser-provided origin, identity, generation, token or scope is used.
 */
type ManagedModeratorProof=Readonly<{clientId:string;channelId:string;botId:string;accessToken:string;canRead:boolean;canGrant:boolean;stillCurrent:()=>Promise<boolean>}>;
export type ManagedFollowerProof=Readonly<{siteId:string;clientId:string;channelId:string;connectionId:string;accessToken:string;stillCurrent:()=>Promise<boolean>}>;
const trustedFollowerProofs=new WeakSet<ManagedFollowerProof>();
export const isManagedFollowerProof=(proof:unknown):proof is ManagedFollowerProof=>!!proof&&typeof proof==="object"&&trustedFollowerProofs.has(proof as ManagedFollowerProof);
/** One exact selected provider event scope; no bearer credential escapes. */
export type ManagedProviderSourceProof=Readonly<{siteId:string;clientId:string;channelId:string;connectionId:string;channelGeneration:string;operatorGeneration:string;eventType:ManagedProviderEventType;scope:string;validatedAtMs:number;expiresAtMs:number;stillCurrent:()=>Promise<boolean>}>;
const trustedProviderSourceProofs=new WeakSet<ManagedProviderSourceProof>();
export const isManagedProviderSourceProof=(proof:unknown):proof is ManagedProviderSourceProof=>!!proof&&typeof proof==="object"&&trustedProviderSourceProofs.has(proof as ManagedProviderSourceProof);
type SourceSelection={eventType:ManagedProviderEventType;onProof:(proof:ManagedProviderSourceProof)=>void};
async function assembleManagedRegistrationPreflight(env:ManagedRegistrationPreflightEnv,siteId:string,fetcher:typeof fetch,now:number,onModeratorProof?:(proof:ManagedModeratorProof)=>void,onFollowerProof?:(proof:ManagedFollowerProof)=>void,sourceSelection?:SourceSelection):Promise<ManagedRegistrationPreflightResult>{
  const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
  if(env.TWITCH_MANAGED_BOT_ENABLED!=="enabled"||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE!=="d1"||env.TWITCH_MANAGED_BOT_REGISTRATION_READY!=="enabled")return failure("disabled");
  if(!clock(now)||!id(siteId,SITE)||!id(env.TWITCH_CLIENT_ID,SITE)||!id(env.TWITCH_CLIENT_SECRET,TOKEN)||!id(env.TWITCH_MANAGED_BOT_USER_ID,USER)||
    typeof env.TWITCH_TOKEN_ENCRYPTION_KEY!=="string"||env.TWITCH_TOKEN_ENCRYPTION_KEY.length===0||
    typeof env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY!=="string"||env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY.length<32||env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY.length>2048||
    !callback(env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL))return failure("configuration_invalid");
  // Copy trusted immutable settings before asynchronous operations.
  const clientId=env.TWITCH_CLIENT_ID,botUserId=env.TWITCH_MANAGED_BOT_USER_ID,canonicalCallback=env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL;
  let first:CredentialRow|null;
  try{first=await readChannelCredential(env,siteId);}catch{return failure("storage_unavailable");}
  if(!first||first.status!=="connected"||!id(first.connectionId,SITE)||!id(first.channelUserId,USER)||!id(first.generation,EPOCH))return failure("channel_disconnected");
  if(first.conflict!==0||first.channelUserId===botUserId)return failure("channel_conflict");
  const row=Object.freeze({...first}),channel=row;
  if(!validTenant(row,actualNow()))return failure("channel_grant_invalid");
  const selectedScope=sourceSelection?MANAGED_PROVIDER_SOURCE_SCOPE[sourceSelection.eventType]:undefined;
  if(selectedScope&&!localScopes(row.scopesJson)?.includes(selectedScope))return failure("channel_grant_invalid");
  let tenantToken:string;
  try{tenantToken=await decryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,row.ciphertext,row.iv);}catch{return failure("channel_grant_invalid");}
  if(!TOKEN.test(tenantToken))return failure("channel_grant_invalid");
  const operator=await verifyStoredManagedBotGrant(env,createManagedBotOperatorGrantStore(env.DB),fetcher,now);
  if(operator.code!=="verified"||!operator.verifiedGrant||!operator.checkCurrent){
    if(operator.code==="storage_unavailable")return failure("storage_unavailable");
    if(operator.code==="provider_unavailable")return failure("provider_unavailable");
    if(operator.code==="grant_changed")return failure("connection_changed");
    return failure("operator_grant_invalid");
  }
  const op=operator.verifiedGrant;
  if(op.clientId!==clientId||op.botUserId!==botUserId)return failure("operator_grant_invalid");
  const tenant=await validateTenant(tenantToken,clientId,channel.channelUserId,fetcher,now,selectedScope);
  if(tenant.code!=="verified")return failure(tenant.code);
  if(sourceSelection&&!tenant.sourceScope)return failure("channel_grant_invalid");
  // Re-read both generations and credentials after both GETs; this is a
  // conservative proof snapshot only. The registration CAS must still
  // enforce the durable generation and live grant predicates atomically.
  let latestCredential:CredentialRow|null;
  try{latestCredential=await readChannelCredential(env,siteId);}catch{return failure("storage_unavailable");}
  const currentOperator=await operator.checkCurrent();
  if(currentOperator==="unavailable")return failure("storage_unavailable");
  const finished=actualNow();
  if(currentOperator!=="current"||!latestCredential||!rowEquals(row,latestCredential)||!validTenant(latestCredential,finished))return failure("connection_changed");
  const expiresAtMs=Math.min(expiry(row.expiresAt),tenant.expiresAt,op.expiresAtMs),validatedAtMs=Math.min(now,op.validatedAtMs);
  if(!clock(finished)||finished-validatedAtMs>PROOF_TTL||expiresAtMs<=finished+MIN_VALID)return failure("operator_grant_invalid");
  const fence=Object.freeze({siteId,channelConnectionId:channel.connectionId,channelUserId:channel.channelUserId,channelGeneration:channel.generation,operatorGeneration:op.generation,botUserId,clientId,callback:canonicalCallback});
  const snapshot:ManagedRegistrationSnapshot=Object.freeze({...fence,enabled:true,channelConnected:true,conflict:false});
  const grant:ManagedRegistrationGrant=Object.freeze({...fence,validatedAtMs,expiresAtMs,channelScopes:tenant.scopes,botScopes:op.botScopes});
  if(onModeratorProof||onFollowerProof||sourceSelection){
    const checkOperatorCurrent=operator.checkCurrent;
    const local=localScopes(row.scopesJson)??[];
    const has=(scope:string)=>local.includes(scope)&&tenant.roleScopes.includes(scope);
    const canGrant=has(TWITCH_MODERATOR_MANAGE_SCOPE),canRead=canGrant||has(TWITCH_MODERATOR_READ_SCOPE);
    const stillCurrent=async()=>{
      try{
        const at=actualNow();
        if(at-validatedAtMs>PROOF_TTL||expiresAtMs<=at+MIN_VALID)return false;
        const latestRow=await readChannelCredential(env,siteId);
        return Boolean(latestRow&&rowEquals(row,latestRow)&&validTenant(latestRow,at)&&await checkOperatorCurrent()==="current");
      }catch{return false;}
    };
    onModeratorProof?.(Object.freeze({clientId,channelId:channel.channelUserId,botId:botUserId,accessToken:tenantToken,canRead,canGrant,stillCurrent}));
    if(sourceSelection&&selectedScope!==undefined&&(selectedScope===""||local.includes(selectedScope))&&tenant.sourceScope&&managedProviderTypeReady(env,sourceSelection.eventType)){
      const proof=Object.freeze({siteId,clientId,channelId:channel.channelUserId,connectionId:channel.connectionId,channelGeneration:channel.generation,operatorGeneration:op.generation,eventType:sourceSelection.eventType,scope:selectedScope,validatedAtMs,expiresAtMs,stillCurrent:async()=>managedProviderTypeReady(env,sourceSelection.eventType)&&await stillCurrent()});
      trustedProviderSourceProofs.add(proof);sourceSelection.onProof(proof);
    }
    if(onFollowerProof&&local.includes(FOLLOW_AGE_SCOPE)&&tenant.followerScope){
      const proof=Object.freeze({siteId,clientId,channelId:channel.channelUserId,connectionId:channel.connectionId,accessToken:tenantToken,stillCurrent});
      trustedFollowerProofs.add(proof);onFollowerProof(proof);
    }
  }
  return Object.freeze({ok:true,active:false,snapshot,grant});
}


// Existing runtime callers never receive credentials or extra channel scopes.
export async function readManagedRegistrationPreflight(env:ManagedRegistrationPreflightEnv,siteId:string,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedRegistrationPreflightResult>{
  return assembleManagedRegistrationPreflight(env,siteId,fetcher,now);
}

/** Server-only, short-lived, exact tenant/managed-bot proof. Never serialize. */
export async function readManagedModeratorProof(env:ManagedRegistrationPreflightEnv,siteId:string,fetcher:typeof fetch=fetch,now=Date.now()):Promise<Readonly<{ok:false;code:FailureCode}>|Readonly<{ok:true;proof:ManagedModeratorProof}>>{
  let proof:ManagedModeratorProof|undefined;
  const result=await assembleManagedRegistrationPreflight(env,siteId,fetcher,now,value=>{proof=value;});
  if(!result.ok)return result;
  return proof?Object.freeze({ok:true,proof}):Object.freeze({ok:false,code:"storage_unavailable"});
}

/** Separate narrowly scoped, server-only broadcaster proof for a signed
 * viewer's self-followage command. No unrelated scopes/token exported by
 * ordinary preflight; both local and provider follower grant must match. */
export async function readManagedFollowerProof(env:ManagedRegistrationPreflightEnv,siteId:string,fetcher:typeof fetch=fetch,now=Date.now()):Promise<Readonly<{ok:false;code:FailureCode}>|Readonly<{ok:true;preflight:Extract<ManagedRegistrationPreflightResult,{ok:true}>;proof:ManagedFollowerProof}>>{
 let proof:ManagedFollowerProof|undefined;
 const result=await assembleManagedRegistrationPreflight(env,siteId,fetcher,now,undefined,value=>{proof=value;});
 if(!result.ok)return result;
 return proof?Object.freeze({ok:true,preflight:result,proof}):Object.freeze({ok:false,code:"channel_grant_invalid"});
}

/** Internal explicit source registration preflight. Existing chatbot
 * preflight and returned ordinary scopes remain unchanged. The caller must
 * still prove current managed registration + authenticated admin and CAS. */
export async function readManagedProviderSourceProof(env:ManagedRegistrationPreflightEnv,siteId:string,eventType:unknown,fetcher:typeof fetch=fetch,now=Date.now()):Promise<Readonly<{ok:false;code:FailureCode}>|Readonly<{ok:true;preflight:Extract<ManagedRegistrationPreflightResult,{ok:true}>;proof:ManagedProviderSourceProof}>>{
 if(env.TWITCH_MANAGED_PROVIDER_SOURCE_READY!=="enabled")return Object.freeze({ok:false,code:"disabled"});
 if(!managedProviderTypeReady(env,eventType))return Object.freeze({ok:false,code:"configuration_invalid"});
 let proof:ManagedProviderSourceProof|undefined;
 const result=await assembleManagedRegistrationPreflight(env,siteId,fetcher,now,undefined,undefined,{eventType:eventType as ManagedProviderEventType,onProof:value=>{proof=value;}});
 if(!result.ok)return result;
 return proof?Object.freeze({ok:true,preflight:result,proof}):Object.freeze({ok:false,code:"channel_grant_invalid"});
}
