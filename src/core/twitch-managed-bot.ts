/** 49.7.A — central SANCI bot grant preflight. No activation, subscription or token writes. */
import type { Env } from "../types/env.ts";
import { verifyConfiguredManagedBotCredential } from "./twitch-managed-bot-credentials.ts";
import { inspectStoredManagedBotGrant, verifyStoredManagedBotGrant } from "./twitch-managed-bot-renewal.ts";
import type { ManagedBotStoredCredentialReport } from "./twitch-managed-bot-renewal.ts";
import { createManagedBotOperatorGrantStore } from "./twitch-managed-bot-operator-store.ts";
import { decryptTwitchToken } from "./twitch-crypto.ts";
import { TWITCH_BOT_SCOPES } from "./twitch-chatbot-oauth.ts";
import { TWITCH_CHATBOT_CHANNEL_SCOPE } from "./twitch-chatbot-sender.ts";

// Platform operator bindings, never tenant configuration or browser inputs. A
// dedicated bot user access token is only used to verify prior grant on the
// same app; the runtime chat transport will use the existing App Access Token.
export type TwitchManagedBotEnv = Pick<Env, "DB" | "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET" | "TWITCH_TOKEN_ENCRYPTION_KEY" | "TWITCH_CHATBOT_EVENTSUB_SECRET" | "TWITCH_EVENTSUB_SECRET"> & {
  TWITCH_MANAGED_BOT_ENABLED?: string;
  TWITCH_MANAGED_BOT_USER_ID?: string;
  TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN?: string;
  TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE?: string;
  TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY?: string;
  TWITCH_MANAGED_BOT_SCHEMA_READY?: string;
};
export const TWITCH_MANAGED_BOT_REQUIRED_OPERATOR_SCOPES = TWITCH_BOT_SCOPES;
export const TWITCH_MANAGED_BOT_REQUIRED_CHANNEL_SCOPE = TWITCH_CHATBOT_CHANNEL_SCOPE;
const ID = /^\d{1,32}$/u;
const SITE = /^[A-Za-z0-9_-]{1,128}$/u;
const CLIENT = /^[A-Za-z0-9_-]{1,128}$/u;
const SECRET = /^[A-Za-z0-9_.~-]{1,2048}$/u;
const SCOPE = /^[a-z][a-z0-9_:.-]{1,100}$/u;
const VALIDATE = "https://id.twitch.tv/oauth2/validate";
const MAX_JSON = 16 * 1024;
const MIN_VALID_SECONDS = 60;

type TenantRecord = {
  connectionId: string | null; broadcasterId: string | null; status: string | null; scopesJson: string | null;
  expiresAt: string | null; accessCiphertext: string | null; accessIv: string | null;
  privateBotStatus: string | null; subscriptionStatus: string | null;
};
export type ManagedTwitchBotReadinessCode = "disabled" | "operator_unconfigured" | "tenant_disconnected" | "tenant_scope_missing" | "tenant_token_expired" | "distinct_account_required" | "private_bot_connected" | "subscription_exists" | "verification_required" | "operator_grant_invalid" | "tenant_grant_invalid" | "connection_changed" | "provider_unavailable" | "storage_unavailable" | "grants_verified";
export type ManagedTwitchBotReadiness = Readonly<{
  mode: "managed";
  code: ManagedTwitchBotReadinessCode;
  // Grant verification is not activation readiness certification. Durable
  // identity selection, registration and verified webhook binding remain separate.
  active: false;
  verification: "not_checked" | "live_provider";
  requiredChannelScope: typeof TWITCH_CHATBOT_CHANNEL_SCOPE;
  requiredOperatorScopes: readonly string[];
}>;
const result = (code: ManagedTwitchBotReadinessCode, verification: ManagedTwitchBotReadiness["verification"] = "not_checked"): ManagedTwitchBotReadiness => Object.freeze({mode:"managed",code,active:false,verification,requiredChannelScope:TWITCH_CHATBOT_CHANNEL_SCOPE,requiredOperatorScopes:Object.freeze([...TWITCH_BOT_SCOPES])});
function storedCredentialSource(env:TwitchManagedBotEnv): boolean {return env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE==="d1";}
function configured(env:TwitchManagedBotEnv): boolean {
  const source=env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE;
  if(source!==undefined&&source!=="env"&&source!=="d1")return false;
  const credentialConfigured=storedCredentialSource(env)?env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled"&&typeof env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY==="string"&&env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY.length>=32&&env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY.length<=2048:typeof env.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN==="string"&&SECRET.test(env.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN);
  return typeof env.TWITCH_MANAGED_BOT_USER_ID === "string" && ID.test(env.TWITCH_MANAGED_BOT_USER_ID) &&
    credentialConfigured &&
    typeof env.TWITCH_CLIENT_ID === "string" && CLIENT.test(env.TWITCH_CLIENT_ID) &&
    typeof env.TWITCH_CLIENT_SECRET === "string" && SECRET.test(env.TWITCH_CLIENT_SECRET) &&
    typeof env.TWITCH_TOKEN_ENCRYPTION_KEY === "string" && env.TWITCH_TOKEN_ENCRYPTION_KEY.length > 0 &&
    typeof (env.TWITCH_CHATBOT_EVENTSUB_SECRET || env.TWITCH_EVENTSUB_SECRET) === "string" && /^[\x21-\x7e]{10,100}$/u.test((env.TWITCH_CHATBOT_EVENTSUB_SECRET || env.TWITCH_EVENTSUB_SECRET)!);
}
function scopes(value:unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 256 || !value.every(s=>typeof s==="string" && SCOPE.test(s))) return null;
  return value;
}
function storedScopes(value:string|null): string[] | null {
  if (typeof value !== "string" || value.length > 32768) return null;
  try {return scopes(JSON.parse(value));}catch{return null;}
}
function expiresAt(value:string|null): number {
  if(!value) return NaN;
  return Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(value)? value.replace(" ","T")+"Z":value);
}
// Site membership must be checked by the route before calling. The only
// targeting input is the authorized site ID; identities are derived from DB.
async function readTenant(env:TwitchManagedBotEnv, siteId:string, includeCiphertext=false):Promise<TenantRecord|null> {
  if (typeof siteId!=="string" || !SITE.test(siteId)) throw Error("INVALID_MANAGED_BOT_SITE");
  // Snapshot callers need only availability, not the credential itself.
  const ciphertext = includeCiphertext ? "t.access_token_ciphertext" : "CASE WHEN length(t.access_token_ciphertext) BETWEEN 1 AND 4096 THEN 'present' END";
  const iv = includeCiphertext ? "t.access_token_iv" : "CASE WHEN length(t.access_token_iv)=16 THEN 'present' END";
  return env.DB.prepare(`SELECT t.id AS connectionId,t.broadcaster_id AS broadcasterId,t.status,t.scopes_json AS scopesJson,
    t.access_token_expires_at AS expiresAt,${ciphertext} AS accessCiphertext,${iv} AS accessIv,
    b.status AS privateBotStatus,s.status AS subscriptionStatus
    FROM (SELECT ? AS site_id) key LEFT JOIN site_twitch_connections t USING(site_id)
    LEFT JOIN bot_connections b USING(site_id) LEFT JOIN chatbot_subscriptions s USING(site_id)`).bind(siteId).first<TenantRecord>();
}
function tenantCode(env:TwitchManagedBotEnv, row:TenantRecord|null, now:number):ManagedTwitchBotReadinessCode {
  if (!row || typeof row.connectionId !== "string" || !row.connectionId || row.status!=="connected" || !row.broadcasterId || !ID.test(row.broadcasterId)) return "tenant_disconnected";
  if (row.broadcasterId===env.TWITCH_MANAGED_BOT_USER_ID) return "distinct_account_required";
  // No switching while a private credential or subscription is still active,
  // pending revocation, unverified or in-flight. Explicit deactivation is a
  // separate workflow; tenant disconnect must not revoke the central user token.
  if (row.privateBotStatus!==null && row.privateBotStatus!=="revoked") return "private_bot_connected";
  if (row.subscriptionStatus!==null) return "subscription_exists";
  if (!storedScopes(row.scopesJson)?.includes(TWITCH_CHATBOT_CHANNEL_SCOPE)) return "tenant_scope_missing";
  if (!Number.isFinite(expiresAt(row.expiresAt)) || expiresAt(row.expiresAt)<=now+MIN_VALID_SECONDS*1000 || !row.accessCiphertext || !row.accessIv) return "tenant_token_expired";
  return "verification_required";
}
function storedOperatorCode(r:ManagedBotStoredCredentialReport):ManagedTwitchBotReadinessCode {
  switch(r.code){
    case "configuration_invalid":case "missing_grant":return "operator_unconfigured";
    case "storage_unavailable":return "storage_unavailable";
    case "provider_unavailable":return "provider_unavailable";
    case "grant_changed":return "connection_changed";
    case "verification_required":return "verification_required";
    default:return "operator_grant_invalid";
  }
}
export async function readManagedTwitchBotReadiness(env:TwitchManagedBotEnv, siteId:string, now=Date.now()):Promise<ManagedTwitchBotReadiness> {
  if(env.TWITCH_MANAGED_BOT_ENABLED!=="enabled") return result("disabled");
  if(!configured(env)) return result("operator_unconfigured");
  if(!Number.isFinite(now)) return result("storage_unavailable");
  try{
    const code=tenantCode(env,await readTenant(env,siteId),now);
    if(code!=="verification_required"||!storedCredentialSource(env))return result(code);
    const operator=await inspectStoredManagedBotGrant(env,createManagedBotOperatorGrantStore(env.DB),now);
    return result(storedOperatorCode(operator));
  }catch{return result("storage_unavailable");}
}
async function boundedJSON(response:Response):Promise<unknown> {
  const declared=response.headers.get("content-length");
  if(declared!==null&&(!/^\d{1,6}$/u.test(declared)||Number(declared)>MAX_JSON)){void response.body?.cancel().catch(()=>undefined);throw Error("INVALID_RESPONSE");}
  if(!response.body)throw Error("INVALID_RESPONSE");
  const reader=response.body.getReader(),bytes=new Uint8Array(MAX_JSON);let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;if(length+value.length>MAX_JSON){void reader.cancel().catch(()=>undefined);throw Error("INVALID_RESPONSE");}bytes.set(value,length);length+=value.length;}}
  finally{reader.releaseLock();}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,length)));
}
type Verification = "valid"|"invalid"|"unavailable";
async function verifyUserToken(token:string,clientId:string,userId:string,required:readonly string[],fetcher:typeof fetch):Promise<Verification> {
  if(!SECRET.test(token))return "invalid";
  try{
    const response=await fetcher(VALIDATE,{method:"GET",headers:{Authorization:`OAuth ${token}`},redirect:"manual",signal:AbortSignal.timeout(4000)});
    if(response.status===401||response.status===403){void response.body?.cancel().catch(()=>undefined);return "invalid";}
    if(!response.ok){void response.body?.cancel().catch(()=>undefined);return "unavailable";}
    const payload=await boundedJSON(response);
    if(!payload||typeof payload!=="object"||Array.isArray(payload))return "invalid";
    const r=payload as Record<string,unknown>, grant=scopes(r.scopes);
    return r.client_id===clientId && r.user_id===userId && typeof r.expires_in==="number" && Number.isSafeInteger(r.expires_in) && r.expires_in>MIN_VALID_SECONDS && grant && required.every(s=>grant.includes(s))?"valid":"invalid";
  }catch{return "unavailable";}
}
/** Explicit live preflight: exactly two bounded GETs, no token refresh, no
 * D1 writes, no subscription creation. Existing connection generation and
 * conflicting bot/subscription are rechecked before reporting grants verified.
 * Do not use this result as authorization for a later write or activation.
 */
export async function verifyManagedTwitchBotReadiness(env:TwitchManagedBotEnv,siteId:string,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedTwitchBotReadiness> {
  if(env.TWITCH_MANAGED_BOT_ENABLED!=="enabled")return result("disabled");
  if(!configured(env))return result("operator_unconfigured");
  if(!Number.isFinite(now))return result("storage_unavailable");
  let row:TenantRecord|null;
  try{row=await readTenant(env,siteId,true);}catch{return result("storage_unavailable");}
  const code=tenantCode(env,row,now);if(code!=="verification_required")return result(code);
  let tenantToken:string;
  try{if(row!.accessCiphertext!.length>4096||row!.accessIv!.length!==16)throw Error("INVALID_STORED_TOKEN");tenantToken=await decryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY!,row!.accessCiphertext!,row!.accessIv!);}catch{return result("tenant_grant_invalid");}
  let storedOperator:ManagedBotStoredCredentialReport|undefined;
  if(storedCredentialSource(env)){
    storedOperator=await verifyStoredManagedBotGrant(env,createManagedBotOperatorGrantStore(env.DB),fetcher,now);
    if(storedOperator.code!=="verified")return result(storedOperatorCode(storedOperator),storedOperator.liveProvider?"live_provider":"not_checked");
  }else{
    const operator=await verifyConfiguredManagedBotCredential(env,fetcher,now);
    if(operator.code!=="verified")return result(["provider_unavailable","provider_rate_limited"].includes(operator.code)?"provider_unavailable":"operator_grant_invalid","live_provider");
  }
  const tenant=await verifyUserToken(tenantToken,env.TWITCH_CLIENT_ID!,row!.broadcasterId!,[TWITCH_CHATBOT_CHANNEL_SCOPE],fetcher);
  if(tenant!=="valid")return result(tenant==="invalid"?"tenant_grant_invalid":"provider_unavailable","live_provider");
  try{
    const current=await readTenant(env,siteId,true);
    if(current?.connectionId!==row!.connectionId||current?.broadcasterId!==row!.broadcasterId||current?.accessCiphertext!==row!.accessCiphertext||current?.accessIv!==row!.accessIv||current?.scopesJson!==row!.scopesJson||current?.expiresAt!==row!.expiresAt||tenantCode(env,current,now)!=="verification_required")return result("connection_changed","live_provider");
  }catch{return result("storage_unavailable","live_provider");}
  if(storedOperator){
    const current=await storedOperator.checkCurrent?.();
    if(current!=="current")return result(current==="unavailable"?"storage_unavailable":"connection_changed","live_provider");
  }
  return result("grants_verified","live_provider");
}
