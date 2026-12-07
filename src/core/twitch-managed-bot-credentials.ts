/** Platform operator credential preparation, not a tenant capability.
 * Read-only Twitch validation and rotation-candidate preflight. This module
 * deliberately has no D1, secret-store, refresh, activation or revoke writer.
 * https://dev.twitch.tv/docs/authentication/validate-tokens/
 * https://dev.twitch.tv/docs/authentication/refresh-tokens/
 */
import { TWITCH_BOT_SCOPES,TWITCH_BOT_MODERATION_SCOPES } from "./twitch-chatbot-oauth.ts";

export type ManagedBotGrantProfile="chat"|"moderation";
const CHAT_PROFILE_SCOPES=Object.freeze([...TWITCH_BOT_SCOPES]);
const MODERATOR_PROFILE_SCOPES=Object.freeze([...CHAT_PROFILE_SCOPES,...TWITCH_BOT_MODERATION_SCOPES]);
export const isManagedBotGrantProfile=(v:unknown):v is ManagedBotGrantProfile=>v==="chat"||v==="moderation";
/** Exactly two approved least-privilege profiles, never arbitrary browser or
 * provider scope lists. Environment credentials retain the chat-only default. */
export const managedBotGrantProfileScopes=(profile:ManagedBotGrantProfile):readonly string[]=>profile==="moderation"?MODERATOR_PROFILE_SCOPES:CHAT_PROFILE_SCOPES;
export type ManagedBotCredentialBindings = {
  TWITCH_CLIENT_ID?: string;
  TWITCH_MANAGED_BOT_USER_ID?: string;
  TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN?: string;
};
const USER_ID = /^\d{1,32}$/u;
const CLIENT = /^[A-Za-z0-9_-]{1,128}$/u;
const CREDENTIAL = /^[A-Za-z0-9_.~-]{1,2048}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const SCOPE = /^[a-z][a-z0-9_:.-]{1,100}$/u;
const VALIDATE = "https://id.twitch.tv/oauth2/validate";
const MAX_RESPONSE_BYTES = 16 * 1024;
const MAX_TTL_SECONDS = 365 * 24 * 60 * 60;
const HOUR_MS = 60 * 60 * 1000;
const EXPIRY_MARGIN_MS = 60 * 1000;
export type ManagedBotCredentialCode = "operator_unconfigured" | "credential_missing" | "credential_invalid" | "clock_invalid" |
  "provider_unavailable" | "provider_rate_limited" | "identity_mismatch" | "scope_missing" | "scope_excess" |
  "expires_soon" | "verified" | "candidate_unchanged";
export type ManagedBotCredentialReport = Readonly<{
  code: ManagedBotCredentialCode;
  purpose: "configured" | "rotation_candidate";
  active: false;
  /** True only for an actual HTTP 401 from the fixed Twitch validate endpoint. */
  providerUnauthorized:boolean;
  verifiedAt: number | null;
  expiresAt: number | null;
  nextValidationDueAt: number | null;
  missingScopes: readonly string[];
  // Count rather than expose arbitrary provider-controlled scope strings.
  unexpectedScopeCount: number;
}>;
type Details = Partial<Pick<ManagedBotCredentialReport,"verifiedAt"|"expiresAt"|"nextValidationDueAt"|"missingScopes"|"unexpectedScopeCount"|"providerUnauthorized">>;
function report(purpose:ManagedBotCredentialReport["purpose"],code:ManagedBotCredentialCode,details:Details={}):ManagedBotCredentialReport {
  return Object.freeze({purpose,code,active:false,providerUnauthorized:false,verifiedAt:null,expiresAt:null,nextValidationDueAt:null,missingScopes:Object.freeze([]),unexpectedScopeCount:0,...details});
}
function isConfig(env:ManagedBotCredentialBindings):boolean {
  return typeof env.TWITCH_CLIENT_ID==="string" && CLIENT.test(env.TWITCH_CLIENT_ID) &&
    typeof env.TWITCH_MANAGED_BOT_USER_ID==="string" && USER_ID.test(env.TWITCH_MANAGED_BOT_USER_ID);
}
function rejectBody(response:Response):void {
  void response.body?.cancel().catch(()=>undefined);
}
async function readBoundedJSON(response:Response):Promise<unknown> {
  const size=response.headers.get("content-length");
  if(size!==null && (!/^\d{1,6}$/u.test(size)||Number(size)>MAX_RESPONSE_BYTES)){rejectBody(response);throw Error("INVALID_RESPONSE");}
  if(!response.body)throw Error("INVALID_RESPONSE");
  const reader=response.body.getReader(), data=new Uint8Array(MAX_RESPONSE_BYTES);
  let length=0;
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(value.length>MAX_RESPONSE_BYTES-length){void reader.cancel().catch(()=>undefined);throw Error("INVALID_RESPONSE");}
      data.set(value,length);length+=value.length;
    }
  } finally {reader.releaseLock();}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(data.subarray(0,length)));
}
async function check(env:ManagedBotCredentialBindings,token:unknown,purpose:ManagedBotCredentialReport["purpose"],fetcher:typeof fetch,now:number,profile:ManagedBotGrantProfile):Promise<ManagedBotCredentialReport> {
  const status=(code:ManagedBotCredentialCode,details?:Details)=>report(purpose,code,details);
  if(!isConfig(env)||!isManagedBotGrantProfile(profile))return status("operator_unconfigured");
  if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-MAX_TTL_SECONDS*1000)return status("clock_invalid");
  if(token===undefined||token===null||token==="")return status("credential_missing");
  if(typeof token!=="string"||!CREDENTIAL.test(token))return status("credential_invalid");
  if(purpose==="rotation_candidate"&&token===env.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN)return status("candidate_unchanged");
  try{
    const response=await fetcher(VALIDATE,{method:"GET",headers:{Authorization:`OAuth ${token}`},redirect:"manual",signal:AbortSignal.timeout(4000)});
    if(response.status===401||response.status===403){rejectBody(response);return status("credential_invalid",{providerUnauthorized:response.status===401});}
    if(response.status===429){rejectBody(response);return status("provider_rate_limited");}
    if(response.status!==200){rejectBody(response);return status("provider_unavailable");}
    const body=await readBoundedJSON(response);
    if(!body||typeof body!=="object"||Array.isArray(body))return status("provider_unavailable");
    const fields=body as Record<string,unknown>;
    // Never use an app token, different Twitch application, or a token for a
    // different bot identity, even when its scopes otherwise look correct.
    if(fields.client_id!==env.TWITCH_CLIENT_ID||fields.user_id!==env.TWITCH_MANAGED_BOT_USER_ID||
      typeof fields.login!=="string"||!LOGIN.test(fields.login))return status("identity_mismatch");
    if(!Array.isArray(fields.scopes)||fields.scopes.length>256||!fields.scopes.every(v=>typeof v==="string"&&SCOPE.test(v))||
      typeof fields.expires_in!=="number"||!Number.isSafeInteger(fields.expires_in)||fields.expires_in<0||fields.expires_in>MAX_TTL_SECONDS)return status("provider_unavailable");
    const scopes=new Set<string>(fields.scopes);
    const expected=managedBotGrantProfileScopes(profile),required=new Set<string>(expected);
    const missingScopes=Object.freeze(expected.filter(v=>!scopes.has(v)));
    const unexpectedScopeCount=[...scopes].filter(v=>!required.has(v)).length;
    const details={missingScopes,unexpectedScopeCount};
    if(missingScopes.length)return status("scope_missing",details);
    // Reject unexpected capabilities. The selected profile is bound to the
    // encrypted operator grant/consent attempt, not inferred from Twitch.
    if(unexpectedScopeCount)return status("scope_excess",details);
    const expiresAt=now+fields.expires_in*1000;
    if(expiresAt<=now+EXPIRY_MARGIN_MS)return status("expires_soon",{...details,expiresAt});
    return status("verified",{...details,verifiedAt:now,expiresAt,nextValidationDueAt:Math.min(now+HOUR_MS,expiresAt-EXPIRY_MARGIN_MS)});
  }catch{return status("provider_unavailable");}
}
/** Operator-side startup/maintenance preflight. Deliberately usable with the
 * feature disabled: verification does not enable it, cache a credential,
 * refresh it, or certify an activation. Never expose this to a tenant.
 */
export function verifyConfiguredManagedBotCredential(env:ManagedBotCredentialBindings,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedBotCredentialReport>{
  return check(env,env.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN,"configured",fetcher,now,"chat");
}
/** Internal validation of an explicitly selected sealed D1 grant profile. */
export function verifyManagedBotProfileCredential(env:ManagedBotCredentialBindings,profile:ManagedBotGrantProfile,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedBotCredentialReport>{
  return check(env,env.TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN,"configured",fetcher,now,profile);
}
/** Validate a prospective replacement before the operator updates secret
 * bindings out-of-band. Candidate must come from a trusted secret input, never
 * a tenant request. The candidate itself, login and token are not returned.
 * This is not a rotation command and never revokes the existing credential.
 */
export function verifyManagedBotRotationCandidate(env:ManagedBotCredentialBindings,candidate:string,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedBotCredentialReport>{
  return check(env,candidate,"rotation_candidate",fetcher,now,"chat");
}
export type ManagedBotCredentialNextStep = "verify_now" | "check_provider_later" | "configure_operator" | "reauthorize_operator" | "review_least_privilege" | "prepare_rotation" | "candidate_ready_for_operator" | "no_action";
/** Read-only advisory schedule for an in-process report. Never use as an
 * authorization cache: identity and credential generations must be verified
 * again before any future activation/write. Twitch requires hourly validation.
 */
export function planManagedBotCredentialMaintenance(r:ManagedBotCredentialReport,now=Date.now()):ManagedBotCredentialNextStep {
  if(!Number.isSafeInteger(now)||now<0)return "verify_now";
  switch(r.code){
    case "operator_unconfigured":case "credential_missing":return "configure_operator";
    case "credential_invalid":case "identity_mismatch":case "scope_missing":return "reauthorize_operator";
    case "scope_excess":return "review_least_privilege";
    case "expires_soon":case "candidate_unchanged":return "prepare_rotation";
    case "provider_unavailable":case "provider_rate_limited":return "check_provider_later";
    case "clock_invalid":return "verify_now";
    case "verified":
      if(r.verifiedAt===null||r.expiresAt===null||r.nextValidationDueAt===null||now<r.verifiedAt||now>=r.nextValidationDueAt)return "verify_now";
      return r.purpose==="rotation_candidate"?"candidate_ready_for_operator":"no_action";
  }
}
