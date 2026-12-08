/** Platform-owned grant renewal. Operator-only, no tenant credential or
 * activation writer; scheduled maintenance uses the exact D1 row CAS.
 * https://dev.twitch.tv/docs/authentication/refresh-tokens/
 */
import { encryptTwitchToken, decryptTwitchToken } from "./twitch-crypto.ts";
import { verifyManagedBotProfileCredential,isManagedBotGrantProfile,managedBotGrantProfileScopes,type ManagedBotGrantProfile } from "./twitch-managed-bot-credentials.ts";
import {verifyChatbotModeratorRole,dispatchVerifiedChatbotModeration,type ChatbotModerationProviderOutcome} from "./chatbot-moderation-dispatch";
import {readTwitchSharedChatSession} from "./twitch-chat-actions";
import type { ManagedBotCredentialBindings, ManagedBotCredentialCode } from "./twitch-managed-bot-credentials.ts";

export type ManagedBotRenewalEnv = Omit<ManagedBotCredentialBindings,"TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN"> & {
  TWITCH_CLIENT_SECRET?: string;
  // Dedicated operator encryption secret, deliberately not the tenant key.
  TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY?: string;
};
export type ManagedBotGrantStatus = "ready" | "refreshing" | "uncertain" | "reauthorization_required";
export type ManagedBotGrantRow = Readonly<{
  generation:number; revision:number; status:ManagedBotGrantStatus;
  clientId:string; botUserId:string; verifiedAt:number; expiresAt:number; nextValidationDueAt:number;
  ciphertext:string; iv:string;
}>;
/** A single operator-owned row. CAS must atomically match the exact revision;
 * null means absent, and no delete/reset/revision reuse is permitted.
 * Never reuse a refreshing row: a crashed POST may already have rotated
 * the provider token. A timed-out claim can only be quarantined, not retried.
 */
export interface ManagedBotGrantStore {
  read():Promise<ManagedBotGrantRow|null>;
  compareAndSwap(expectedRevision:number|null,replacement:ManagedBotGrantRow):Promise<boolean>;
}
export interface ManagedBotGrantMaintenanceStore extends ManagedBotGrantStore {
  compareAndSwapExact(expected:ManagedBotGrantRow,replacement:ManagedBotGrantRow):Promise<boolean>;
}
export type ManagedBotMaintenanceEnv = ManagedBotRenewalEnv & {
  TWITCH_MANAGED_BOT_MAINTENANCE_READY?:string;
  TWITCH_MANAGED_BOT_SCHEMA_READY?:string;
  TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE?:string;
};
type Tokens = {accessToken:string;refreshToken:string;verifiedAt:number;expiresAt:number;nextValidationDueAt:number;profile:ManagedBotGrantProfile;refreshClaim?:{revision:number;startedAt:number}};
// Bound well beyond the scheduled Worker and provider request timeouts.
export const MANAGED_REFRESH_QUARANTINE_MS=20*60*1000;
type Configuration = {clientId:string;clientSecret:string;botId:string;key:string};
const CLIENT = /^[A-Za-z0-9_-]{1,128}$/u;
const ACCESS = /^[A-Za-z0-9_.~-]{1,2048}$/u;
const REFRESH = /^[\x21-\x7e]{1,2048}$/u;
const ID = /^\d{1,32}$/u;
const B64 = /^[A-Za-z0-9_-]+$/u;
const MAX_TTL_SECONDS=365*24*60*60;
const MAX_BODY=16*1024;
const MAX_CIPHERTEXT=16384;
const PROVIDER="https://id.twitch.tv/oauth2/token";
const finiteRevision=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
const clock=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER-MAX_TTL_SECONDS*1000;
const credential=(v:unknown,regex:RegExp):v is string=>typeof v==="string"&&regex.test(v);
function config(env:ManagedBotRenewalEnv):Configuration|null {
  if(!credential(env.TWITCH_CLIENT_ID,CLIENT)||!credential(env.TWITCH_CLIENT_SECRET,ACCESS)||!credential(env.TWITCH_MANAGED_BOT_USER_ID,ID)||
     typeof env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY!=="string"||env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY.length<32||env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY.length>2048)return null;
  return {clientId:env.TWITCH_CLIENT_ID,clientSecret:env.TWITCH_CLIENT_SECRET,botId:env.TWITCH_MANAGED_BOT_USER_ID,key:env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY};
}
export function isManagedBotGrantRow(row:unknown):row is ManagedBotGrantRow {
  if(!row||typeof row!=="object")return false;
  const r=row as ManagedBotGrantRow;
  return finiteRevision(r.generation)&&finiteRevision(r.revision)&&r.revision>=r.generation&&
    ["ready","refreshing","uncertain","reauthorization_required"].includes(r.status)&&
    credential(r.clientId,CLIENT)&&credential(r.botUserId,ID)&&clock(r.verifiedAt)&&clock(r.expiresAt)&&clock(r.nextValidationDueAt)&&
    r.expiresAt>r.verifiedAt+60000&&r.nextValidationDueAt>r.verifiedAt&&r.nextValidationDueAt<=Math.min(r.verifiedAt+3600000,r.expiresAt-60000)&&
    typeof r.ciphertext==="string"&&r.ciphertext.length>0&&r.ciphertext.length<=MAX_CIPHERTEXT&&B64.test(r.ciphertext)&&
    typeof r.iv==="string"&&r.iv.length===16&&B64.test(r.iv);
}
function tokenPairValid(access:unknown,refresh:unknown):boolean {
  return credential(access,ACCESS)&&credential(refresh,REFRESH)&&access!==refresh;
}
function importedTokensValid(value:unknown):value is Omit<Tokens,"profile"> & {profile?:ManagedBotGrantProfile} {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const v=value as Tokens;
  return (v.refreshClaim===undefined||(!!v.refreshClaim&&typeof v.refreshClaim==="object"&&finiteRevision(v.refreshClaim.revision)&&clock(v.refreshClaim.startedAt)&&v.refreshClaim.startedAt>=v.verifiedAt))&&
    (v.profile===undefined||isManagedBotGrantProfile(v.profile))&&tokenPairValid(v.accessToken,v.refreshToken)&&clock(v.verifiedAt)&&clock(v.expiresAt)&&clock(v.nextValidationDueAt)&&
    v.expiresAt>v.verifiedAt+60000&&v.nextValidationDueAt>v.verifiedAt&&v.nextValidationDueAt<=Math.min(v.verifiedAt+3600000,v.expiresAt-60000);
}
const keyFor=(c:Configuration,generation:number)=>JSON.stringify(["managed-twitch-bot-operator/v1",c.key,c.clientId,c.botId,generation]);
async function seal(c:Configuration,generation:number,revision:number,tokens:Tokens):Promise<ManagedBotGrantRow>{
  if(!importedTokensValid(tokens)||!isManagedBotGrantProfile(tokens.profile))throw Error("INVALID_MANAGED_BOT_GRANT");
  const encoded=await encryptTwitchToken(keyFor(c,generation),JSON.stringify(tokens));
  const row=Object.freeze({generation,revision,status:"ready" as const,clientId:c.clientId,botUserId:c.botId,verifiedAt:tokens.verifiedAt,expiresAt:tokens.expiresAt,nextValidationDueAt:tokens.nextValidationDueAt,...encoded});
  if(!isManagedBotGrantRow(row))throw Error("INVALID_MANAGED_BOT_GRANT");
  return row;
}
async function open(c:Configuration,row:ManagedBotGrantRow):Promise<Tokens>{
  if(!isManagedBotGrantRow(row)||row.clientId!==c.clientId||row.botUserId!==c.botId)throw Error("INVALID_MANAGED_BOT_GRANT");
  const payload:unknown=JSON.parse(await decryptTwitchToken(keyFor(c,row.generation),row.ciphertext,row.iv));
  if(!importedTokensValid(payload)||payload.verifiedAt!==row.verifiedAt||payload.expiresAt!==row.expiresAt||payload.nextValidationDueAt!==row.nextValidationDueAt)throw Error("INVALID_MANAGED_BOT_GRANT");
  const claim=payload.refreshClaim;
  if(claim&&(row.status==="ready"||row.revision!==(row.status==="refreshing"?claim.revision:claim.revision+1)))throw Error("INVALID_MANAGED_BOT_REFRESH_CLAIM");
  // Legacy 0055 payloads omitted the profile. Never infer an upgraded
  // profile from live scope responses or accept unknown sealed versions.
  return Object.freeze({...payload,profile:payload.profile??"chat"});
}
/** Local persisted profile inspection, no provider or storage write. Only
 * redacted metadata may leave the operator credential module. */
export async function inspectManagedBotGrantProfile(env:ManagedBotRenewalEnv,row:ManagedBotGrantRow|null,now=Date.now()):Promise<{profile:ManagedBotGrantProfile|null;ready:boolean}>{
  const c=config(env);if(!c||!row||!clock(now))return {profile:null,ready:false};
  try{const tokens=await open(c,row);return {profile:tokens.profile,ready:freshStoredRow(row,now)};}catch{return {profile:null,ready:false};}
}
export type ManagedBotStoredCredentialCode = "configuration_invalid"|"missing_grant"|"credential_invalid"|"operator_recovery_required"|"validation_due"|"storage_unavailable"|"grant_changed"|"verification_required"|"provider_unavailable"|"verified";
type ReadOnlyGrantStore = Pick<ManagedBotGrantStore,"read">;
type CurrentFence = () => Promise<"current"|"changed"|"unavailable">;
type StoredVerifiedGrant = Readonly<{generation:string;clientId:string;botUserId:string;validatedAtMs:number;expiresAtMs:number;botScopes:readonly string[]}>;
export type ManagedBotStoredCredentialReport = Readonly<{
  code:ManagedBotStoredCredentialCode;active:false;liveProvider:boolean;
  // Server-only closure captures the original encrypted row. No token, row,
  // ciphertext or reusable authorization proof is returned to the caller.
  checkCurrent?:CurrentFence;
  /** Internal provider evidence, never expose as public readiness or activation. */
  verifiedGrant?:StoredVerifiedGrant;
}>;
const storedReport=(code:ManagedBotStoredCredentialCode,liveProvider=false,checkCurrent?:CurrentFence,verifiedGrant?:StoredVerifiedGrant):ManagedBotStoredCredentialReport=>
  Object.freeze({code,active:false,liveProvider,...(checkCurrent?{checkCurrent}:{}),...(verifiedGrant?{verifiedGrant}:{})});
type StoredCredential = {row:ManagedBotGrantRow;tokens:Tokens};
type StoredRead = {code:"verification_required";credential:StoredCredential} | {code:Exclude<ManagedBotStoredCredentialCode,"verification_required"|"verified"|"provider_unavailable"|"grant_changed">};
function freshStoredRow(row:ManagedBotGrantRow,now:number):boolean {
  return row.status==="ready"&&now>=row.verifiedAt&&now<row.nextValidationDueAt&&row.expiresAt>now+60000;
}
async function readStored(c:Configuration,store:ReadOnlyGrantStore,now:number):Promise<StoredRead>{
  let row:ManagedBotGrantRow|null;
  try{row=await store.read();}catch{return {code:"storage_unavailable"};}
  if(!row)return {code:"missing_grant"};
  if(!isManagedBotGrantRow(row)||row.clientId!==c.clientId||row.botUserId!==c.botId)return {code:"credential_invalid"};
  if(row.status!=="ready")return {code:"operator_recovery_required"};
  if(!freshStoredRow(row,now))return {code:"validation_due"};
  // Copy before asynchronous work; storage callers must not be able to
  // mutate the captured original object in-place across the provider GET.
  row=Object.freeze({...row});
  try{return {code:"verification_required",credential:{row,tokens:await open(c,row)}};}
  catch{return {code:"credential_invalid"};}
}
function sameGrant(a:ManagedBotGrantRow,b:ManagedBotGrantRow):boolean{
  return a.generation===b.generation&&a.revision===b.revision&&a.status===b.status&&
    a.clientId===b.clientId&&a.botUserId===b.botUserId&&a.verifiedAt===b.verifiedAt&&
    a.expiresAt===b.expiresAt&&a.nextValidationDueAt===b.nextValidationDueAt&&a.ciphertext===b.ciphertext&&a.iv===b.iv;
}
/** Read-only snapshot for an explicitly selected operator grant store. It
 * verifies bound encryption and the persisted hourly deadline; it never
 * silently falls back to environment access tokens or resets that deadline.
 */
export async function inspectStoredManagedBotGrant(env:ManagedBotRenewalEnv,store:ReadOnlyGrantStore,now=Date.now()):Promise<ManagedBotStoredCredentialReport>{
  const c=config(env);
  if(!c||!clock(now))return storedReport("configuration_invalid");
  const read=await readStored(c,store,now);
  return storedReport(read.code);
}
/** Live stored credential preflight. GET only, no writes or token refresh.
 * A stale persisted deadline requires operator maintenance; a live GET
 * cannot extend a durable deadline without committing a verified update.
 * The current-row closure also checks after subsequent tenant verification,
 * but must never authorize a later write or replace atomic CAS fencing.
 */
export async function verifyStoredManagedBotGrant(env:ManagedBotRenewalEnv,store:ReadOnlyGrantStore,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedBotStoredCredentialReport>{
  const started=Date.now(), c=config(env);
  if(!c||!clock(now))return storedReport("configuration_invalid");
  const read=await readStored(c,store,now);
  if(read.code!=="verification_required")return storedReport(read.code);
  const {row,tokens}=read.credential;
  const live=await verifyManagedBotProfileCredential({TWITCH_CLIENT_ID:c.clientId,TWITCH_MANAGED_BOT_USER_ID:c.botId,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:tokens.accessToken},tokens.profile,fetcher,now);
  if(live.code!=="verified"||live.expiresAt===null)return storedReport(live.code==="provider_unavailable"||live.code==="provider_rate_limited"?"provider_unavailable":"credential_invalid",true);
  const checkCurrent:CurrentFence=async()=>{
    try{
      const latest=await store.read();
      const elapsed=Math.max(0,Date.now()-started);
      const effectiveNow=now+elapsed;
      return latest&&isManagedBotGrantRow(latest)&&sameGrant(row,latest)&&freshStoredRow(latest,effectiveNow)&&live.expiresAt!>effectiveNow+60000?"current":"changed";
    }catch{return "unavailable";}
  };
  const stillCurrent=await checkCurrent();
  if(stillCurrent!=="current")return storedReport(stillCurrent==="unavailable"?"storage_unavailable":"grant_changed",true);
  return storedReport("verified",true,checkCurrent,Object.freeze({generation:String(row.generation),clientId:row.clientId,botUserId:row.botUserId,validatedAtMs:now,expiresAtMs:Math.min(row.expiresAt,row.nextValidationDueAt,live.expiresAt),botScopes:Object.freeze([...managedBotGrantProfileScopes(tokens.profile)])}));
}
/** No shared user token escapes this module. Only the exact single-message
 * DELETE action is available to an independently authorized, reserved runtime
 * occurrence. The caller must atomically CAS its receipt, release and actor
 * with this exact sealed-row fence immediately before the sole request. */
export async function dispatchStoredManagedBotSingleDelete(env:ManagedBotRenewalEnv,store:ReadOnlyGrantStore,input:Readonly<{
 generation:string;clientId:string;botId:string;channelId:string;targetUserId:string;messageId:string;
 beforeRead:(proof:Readonly<{sql:string;values:readonly unknown[]}>)=>Promise<boolean>;
 claim:(proof:Readonly<{sql:string;values:readonly unknown[]}>)=>Promise<boolean>;
 after:(proof:Readonly<{sql:string;values:readonly unknown[]}>,outcome:ChatbotModerationProviderOutcome)=>Promise<boolean>;
 now:()=>number;
}>):Promise<ChatbotModerationProviderOutcome|"dispatch_cancelled"|"dispatch_grant_unverified"|"role_missing"|"shared_chat_blocked">{
 let dispatched=false;
 try{
  const c=config(env),now=input.now();if(!c||!clock(now)||input.clientId!==c.clientId||input.botId!==c.botId||!ID.test(input.channelId)||!ID.test(input.targetUserId)||input.channelId===input.botId||input.targetUserId===input.channelId||input.targetUserId===input.botId||!/^[A-Za-z0-9_-]{1,128}$/u.test(input.messageId))return "dispatch_cancelled";
  const read=await readStored(c,store,now);if(read.code!=="verification_required")return "dispatch_grant_unverified";
  const {row,tokens}=read.credential;if(tokens.profile!=="moderation"||String(row.generation)!==input.generation)return "dispatch_grant_unverified";
  const proof=Object.freeze({sql:`EXISTS(SELECT 1 FROM twitch_managed_bot_operator_grant WHERE id=1 AND generation=? AND revision=? AND status='ready' AND client_id=? AND bot_user_id=? AND verified_at=? AND expires_at=? AND next_validation_due_at=? AND ciphertext=? AND iv=?)`,values:Object.freeze([row.generation,row.revision,row.clientId,row.botUserId,row.verifiedAt,row.expiresAt,row.nextValidationDueAt,row.ciphertext,row.iv])});
  const stillFresh=()=>clock(input.now())&&input.now()>=now&&input.now()-now<=15_000&&freshStoredRow(row,input.now())&&env.TWITCH_CLIENT_ID===c.clientId&&env.TWITCH_MANAGED_BOT_USER_ID===c.botId&&env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY===c.key;
  const allowed=async()=>stillFresh()&&await input.beforeRead(proof)&&stillFresh();
  if(!await allowed())return "dispatch_cancelled";
  const live=await verifyManagedBotProfileCredential({TWITCH_CLIENT_ID:c.clientId,TWITCH_MANAGED_BOT_USER_ID:c.botId,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:tokens.accessToken},"moderation",fetch,now);
  if(live.code!=="verified"||live.expiresAt===null||live.expiresAt<=input.now()+60000)return "dispatch_grant_unverified";
  const context={clientId:c.clientId,accessToken:tokens.accessToken,botId:c.botId,channelId:input.channelId};
  const role=await verifyChatbotModeratorRole(context,allowed);
  if(role!=="verified")return role==="role_missing"?"role_missing":"dispatch_grant_unverified";
  if(!await allowed())return "dispatch_cancelled";
  const shared=await readTwitchSharedChatSession({...context,broadcasterId:input.channelId,beforeProviderRead:async()=>{if(!await allowed())throw Error("FENCE_CHANGED");}});
  if(shared)return "shared_chat_blocked";
  if(!stillFresh()||!await input.claim(proof)||!stillFresh())return "dispatch_cancelled";
  // Deliberately no OAuth refresh/retry, WARN, timeout, ban or empty message
  // ID. The provider adapter issues only one exact DELETE and returns fixed
  // outcomes. A lost persistence or authority proof is uncertain.
  dispatched=true;
  const outcome=await dispatchVerifiedChatbotModeration({...context,messageId:input.messageId,targetUserId:input.targetUserId,action:{kind:"delete"}});
  return stillFresh()&&await input.after(proof,outcome)?outcome:"provider_uncertain";
 }catch{return dispatched?"provider_uncertain":"dispatch_cancelled";}
}
// Durable ready-row candidates must come from this module's independent
// validation/seal path, not caller-fabricated ciphertext. Legacy revision
// CAS remains for same-profile callers; profile changes require exact CAS.
const verifiedReadyCandidates=new WeakMap<ManagedBotGrantRow,{previous:ManagedBotGrantRow|null;profileChanged:boolean}>();
const verifiedValidationUpdates=new WeakMap<ManagedBotGrantRow,ManagedBotGrantRow>();
export function isVerifiedManagedBotReadyCandidate(replacement:ManagedBotGrantRow,previous:ManagedBotGrantRow|null):boolean{
  const proof=verifiedReadyCandidates.get(replacement);
  return !!proof&&proof.previous===previous;
}
export function isVerifiedManagedBotRevisionCandidate(replacement:ManagedBotGrantRow,expectedRevision:number|null):boolean{
  const proof=verifiedReadyCandidates.get(replacement);
  return !!proof&&!proof.profileChanged&&(proof.previous?.revision??null)===expectedRevision;
}
export function isVerifiedManagedBotValidationUpdate(expected:ManagedBotGrantRow,replacement:ManagedBotGrantRow):boolean{
  return verifiedValidationUpdates.get(replacement)===expected;
}
export type ManagedBotPreparedGrant = {code:"prepared";row:ManagedBotGrantRow} | {code:"configuration_invalid"|"credential_invalid"|"storage_unavailable"|ManagedBotCredentialCode;row?:never};
/** Prepare an encrypted first-generation grant from a trusted operator OAuth
 * result. Access token is independently validated; opaque refresh token pair
 * cannot be proved usable without a mutating refresh. Store insertion is a
 * later explicit operator action, not tenant authorization. No raw token is
 * returned or written anywhere, and no refresh/revoke is performed here.
 */
export async function prepareInitialManagedBotGrant(env:ManagedBotRenewalEnv,accessToken:string,refreshToken:string,fetcher:typeof fetch=fetch,now=Date.now(),profile:ManagedBotGrantProfile="chat"):Promise<ManagedBotPreparedGrant>{
  const c=config(env);
  if(!c||!clock(now)||!isManagedBotGrantProfile(profile))return {code:"configuration_invalid"};
  if(!tokenPairValid(accessToken,refreshToken))return {code:"credential_invalid"};
  const result=await verifyManagedBotProfileCredential({TWITCH_CLIENT_ID:c.clientId,TWITCH_MANAGED_BOT_USER_ID:c.botId,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:accessToken},profile,fetcher,now);
  if(result.code!=="verified"||result.expiresAt===null||result.nextValidationDueAt===null)return {code:result.code};
  try{
    const row=await seal(c,1,1,{accessToken,refreshToken,profile,verifiedAt:now,expiresAt:result.expiresAt,nextValidationDueAt:result.nextValidationDueAt});
    verifiedReadyCandidates.set(row,{previous:null,profileChanged:false});
    return {code:"prepared",row};
  }
  catch{return {code:"storage_unavailable"};}
}
/** Prepare a manually obtained replacement for a known generation. Recovery
 * from a refreshing row requires separate explicit operator reconciliation;
 * do not use this helper as a timeout takeover. Candidate is not persisted.
 */
// Only an independently verified, changed profile candidate from this module
// may replace a ready grant through the exact-row consent CAS. Object identity
// prevents a forged/copied row from becoming a same-request consent proof.
const verifiedProfileChanges=new WeakMap<ManagedBotGrantRow,ManagedBotGrantRow>();
export function isVerifiedManagedBotProfileChange(expected:ManagedBotGrantRow,replacement:ManagedBotGrantRow):boolean{
  return verifiedProfileChanges.get(replacement)===expected;
}
export async function prepareReplacementManagedBotGrant(env:ManagedBotRenewalEnv,previous:ManagedBotGrantRow,accessToken:string,refreshToken:string,fetcher:typeof fetch=fetch,now=Date.now(),requestedProfile?:ManagedBotGrantProfile):Promise<ManagedBotPreparedGrant>{
  const c=config(env);
  if(!c||!clock(now)||(requestedProfile!==undefined&&!isManagedBotGrantProfile(requestedProfile))||!isManagedBotGrantRow(previous)||previous.status==="refreshing"||previous.revision>=Number.MAX_SAFE_INTEGER||previous.generation>=Number.MAX_SAFE_INTEGER||
    previous.clientId!==c.clientId||previous.botUserId!==c.botId||now<previous.verifiedAt)return {code:"configuration_invalid"};
  if(!tokenPairValid(accessToken,refreshToken))return {code:"credential_invalid"};
  let old:Tokens;
  try{old=await open(c,previous);}catch{return {code:"credential_invalid"};}
  if(old.accessToken===accessToken||old.refreshToken===refreshToken)return {code:"candidate_unchanged"};
  const profile=requestedProfile??old.profile;
  const result=await verifyManagedBotProfileCredential({TWITCH_CLIENT_ID:c.clientId,TWITCH_MANAGED_BOT_USER_ID:c.botId,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:accessToken},profile,fetcher,now);
  if(result.code!=="verified"||result.expiresAt===null||result.nextValidationDueAt===null)return {code:result.code};
  try{
    const row=await seal(c,previous.generation+1,previous.revision+1,{accessToken,refreshToken,profile,verifiedAt:now,expiresAt:result.expiresAt,nextValidationDueAt:result.nextValidationDueAt});
    verifiedReadyCandidates.set(row,{previous,profileChanged:profile!==old.profile});
    if(profile!==old.profile)verifiedProfileChanges.set(row,previous);
    return {code:"prepared",row};
  }
  catch{return {code:"storage_unavailable"};}
}
export type ManagedBotRenewalCode = "configuration_invalid"|"missing_grant"|"generation_changed"|"operator_recovery_required"|"credential_invalid"|"storage_unavailable"|"storage_conflict"|"storage_uncertain"|"provider_uncertain"|"reauthorization_required"|"renewed";
export type ManagedBotRenewalReport = Readonly<{code:ManagedBotRenewalCode;active:false;generation:number|null}>;
const report=(code:ManagedBotRenewalCode,generation:number|null=null):ManagedBotRenewalReport=>Object.freeze({code,active:false,generation});
const discard=(r:Response):void=>{void r.body?.cancel().catch(()=>undefined);};
async function readBoundedJSON(r:Response):Promise<unknown>{
  const size=r.headers.get("content-length");
  if(size!==null&&(!/^\d{1,6}$/u.test(size)||Number(size)>MAX_BODY)){discard(r);throw Error("INVALID_PROVIDER_RESPONSE");}
  if(!r.body)throw Error("INVALID_PROVIDER_RESPONSE");
  const reader=r.body.getReader(),data=new Uint8Array(MAX_BODY);let length=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(length+value.length>MAX_BODY){void reader.cancel().catch(()=>undefined);throw Error("INVALID_PROVIDER_RESPONSE");}data.set(value,length);length+=value.length;}}
  finally{reader.releaseLock();}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(data.subarray(0,length)));
}
type RefreshResponse = {kind:"success";accessToken:string;refreshToken:string;expiresIn:number} | {kind:"reauthorization_required"} | {kind:"provider_uncertain"};
function exactRefreshScopes(value:unknown,profile:ManagedBotGrantProfile):boolean{
  // Twitch documents scope arrays and a single-scope string. Accept only the
  // exact required set, including canonical space-delimited OAuth strings.
  const scopes=typeof value==="string"?value.split(" "):value;
  const expected=managedBotGrantProfileScopes(profile);
  return Array.isArray(scopes)&&scopes.length===expected.length&&expected.every(s=>scopes.includes(s));
}
async function exchange(c:Configuration,refreshToken:string,profile:ManagedBotGrantProfile,fetcher:typeof fetch):Promise<RefreshResponse>{
  try{
    const response=await fetcher(PROVIDER,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token:refreshToken,client_id:c.clientId,client_secret:c.clientSecret}),redirect:"manual",signal:AbortSignal.timeout(4000)});
    // Invalid refresh grant or client authentication requires operator
    // attention; do not retry any POST automatically, even a 429/5xx.
    if(response.status===400||response.status===401||response.status===403){discard(response);return {kind:"reauthorization_required"};}
    if(response.status!==200){discard(response);return {kind:"provider_uncertain"};}
    const body=await readBoundedJSON(response);
    if(!body||typeof body!=="object"||Array.isArray(body))return {kind:"provider_uncertain"};
    const r=body as Record<string,unknown>;
    if(!credential(r.access_token,ACCESS)||!credential(r.refresh_token,REFRESH)||r.access_token===r.refresh_token||
      typeof r.token_type!=="string"||r.token_type.toLowerCase()!=="bearer"||
      typeof r.expires_in!=="number"||!Number.isSafeInteger(r.expires_in)||r.expires_in<=60||r.expires_in>MAX_TTL_SECONDS||
      !exactRefreshScopes(r.scope,profile))return {kind:"provider_uncertain"};
    return {kind:"success",accessToken:r.access_token,refreshToken:r.refresh_token,expiresIn:r.expires_in};
  }catch{return {kind:"provider_uncertain"};}
}
/** React to a trusted provider 401 for a previously used generation. Never
 * invoke directly from a browser/tenant request or based only on token age.
 * The atomic refreshing claim precedes the only provider POST. A claimed
 * row is never automatically reopened/retried, including after process crash,
 * HTTP ambiguity or a storage failure following the provider write.
 */
export async function renewManagedBotGrantAfter401(env:ManagedBotRenewalEnv,store:ManagedBotGrantStore,expectedGeneration:number,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedBotRenewalReport>{
  const c=config(env);
  if(!c||!clock(now)||!finiteRevision(expectedGeneration))return report("configuration_invalid");
  let row:ManagedBotGrantRow|null;
  try{row=await store.read();}catch{return report("storage_unavailable");}
  if(!row)return report("missing_grant");
  if(!isManagedBotGrantRow(row)||row.revision>Number.MAX_SAFE_INTEGER-2||row.generation>=Number.MAX_SAFE_INTEGER)return report("credential_invalid");
  if(row.generation!==expectedGeneration)return report("generation_changed",row.generation);
  if(row.status!=="ready")return report("operator_recovery_required",row.generation);
  row=Object.freeze({...row});
  let tokens:Tokens;
  try{tokens=await open(c,row);}catch{return report("credential_invalid",row.generation);}
  if(now<tokens.verifiedAt)return report("configuration_invalid",row.generation);
  // Durable adapters support full-row fencing; preserve the older abstract
  // revision-CAS contract only for explicitly provided legacy adapters.
  const exact=(store as Partial<ManagedBotGrantMaintenanceStore>).compareAndSwapExact;
  return renewFromRow(c,row,tokens,fetcher,now,typeof exact==="function"?(expected,next)=>exact.call(store,expected,next):(expected,next)=>store.compareAndSwap(expected.revision,next));
}
type ExactMutator=(expected:ManagedBotGrantRow,replacement:ManagedBotGrantRow)=>Promise<boolean>;
// Only this module can issue a same-authorization refresh completion. The
// exact frozen objects bind a single verified result to the original durable
// claim; no generic CAS, OAuth re-consent or crashed refresh may reuse it.
const verifiedRefreshClaims=new WeakMap<ManagedBotGrantRow,ManagedBotGrantRow>();
const verifiedRefreshStarts=new WeakMap<ManagedBotGrantRow,ManagedBotGrantRow>();
export function isVerifiedManagedBotRefreshStart(expected:ManagedBotGrantRow,replacement:ManagedBotGrantRow):boolean{
  return verifiedRefreshStarts.get(replacement)===expected;
}
/** Legacy rows have no authenticated claim clock. Only explicit operator
 * abandonment may quarantine one long after credential expiry; expiry is
 * an eligibility bound, not proof of when the remote request began. */
export async function inspectManagedBotRefreshQuarantine(env:ManagedBotRenewalEnv,row:ManagedBotGrantRow|null,now=Date.now()):Promise<"stamped"|"legacy"|null>{
  const c=config(env);if(!c||!clock(now)||!row||row.status!=="refreshing"||row.revision>=Number.MAX_SAFE_INTEGER)return null;
  try{const tokens=await open(c,row);
    if(tokens.refreshClaim)return now-tokens.refreshClaim.startedAt>=MANAGED_REFRESH_QUARANTINE_MS?"stamped":null;
    return now-row.expiresAt>=MANAGED_REFRESH_QUARANTINE_MS?"legacy":null;
  }catch{return null;}
}
export function isVerifiedScheduledManagedRefresh(claim:ManagedBotGrantRow,replacement:ManagedBotGrantRow):boolean{
  return verifiedRefreshClaims.get(replacement)===claim;
}
async function renewFromRow(c:Configuration,row:ManagedBotGrantRow,tokens:Tokens,fetcher:typeof fetch,now:number,mutate:ExactMutator,preserveAuthorization=false):Promise<ManagedBotRenewalReport>{
  if(row.revision>Number.MAX_SAFE_INTEGER-2||(!preserveAuthorization&&row.generation>=Number.MAX_SAFE_INTEGER))return report("credential_invalid",row.generation);
  let claim:ManagedBotGrantRow;
  try{
    // Scheduled claims persist their actual start time inside the encrypted
    // grant. No separate schema or untrusted browser clock is needed.
    const stamp=preserveAuthorization?await encryptTwitchToken(keyFor(c,row.generation),JSON.stringify({...tokens,refreshClaim:{revision:row.revision+1,startedAt:now}})):{};
    claim=Object.freeze({...row,...stamp,revision:row.revision+1,status:"refreshing"});
    if(preserveAuthorization)verifiedRefreshStarts.set(claim,row);
  }catch{return report("storage_unavailable",row.generation);}
  try{if(!await mutate(row,claim))return report("storage_conflict",row.generation);}
  catch{return report("storage_uncertain",row.generation);}
  finally{verifiedRefreshStarts.delete(claim);}
  const finalize=async(next:ManagedBotGrantRow,code:ManagedBotRenewalCode):Promise<ManagedBotRenewalReport>=>{
    // On ambiguous final CAS do not try a second CAS: it may have committed.
    try{if(!await mutate(claim,next))return report("storage_uncertain",row!.generation);}
    catch{return report("storage_uncertain",row!.generation);}
    return report(code,next.generation);
  };
  const failed=(status:"uncertain"|"reauthorization_required",code:ManagedBotRenewalCode)=>finalize(Object.freeze({...claim,revision:claim.revision+1,status}),code);
  const refreshed=await exchange(c,tokens.refreshToken,tokens.profile,fetcher);
  if(refreshed.kind==="reauthorization_required")return failed("reauthorization_required","reauthorization_required");
  if(refreshed.kind==="provider_uncertain")return failed("uncertain","provider_uncertain");
  // Twitch may return a replacement refresh token; the old token is never
  // used again. Commit the new access+refresh pair atomically only after the
  // returned access token independently proves the exact bot and app grant.
  const verified=await verifyManagedBotProfileCredential({TWITCH_CLIENT_ID:c.clientId,TWITCH_MANAGED_BOT_USER_ID:c.botId,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:refreshed.accessToken},tokens.profile,fetcher,now);
  if(verified.code!=="verified"||verified.expiresAt===null||verified.nextValidationDueAt===null)return failed("uncertain","provider_uncertain");
  const expiresAt=Math.min(now+refreshed.expiresIn*1000,verified.expiresAt);
  let next:ManagedBotGrantRow;
  try{
    // A scheduled 401 followed by the exact stored refresh pair's successful
    // exchange and independent identity/scope validation extends the SAME
    // authorization. Keep the epoch used by existing signed registrations.
    // The independently increasing revision still invalidates stale full-row
    // proofs and the refreshing status blocks all sends during the exchange.
    next=await seal(c,preserveAuthorization?row.generation:row.generation+1,claim.revision+1,{accessToken:refreshed.accessToken,refreshToken:refreshed.refreshToken,profile:tokens.profile,verifiedAt:now,expiresAt,nextValidationDueAt:Math.min(verified.nextValidationDueAt,expiresAt-60000)});
    if(preserveAuthorization)verifiedRefreshClaims.set(next,claim);
    else verifiedReadyCandidates.set(next,{previous:claim,profileChanged:false});
  }
  catch{return failed("uncertain","provider_uncertain");}
  try{return await finalize(next,"renewed");}finally{verifiedRefreshClaims.delete(next);}
}

export type ManagedBotMaintenanceCode = ManagedBotRenewalCode | "disabled"|"not_due"|"validated"|"validation_due"|"provider_unavailable"|"provider_rate_limited";
export type ManagedBotMaintenanceReport = Readonly<{code:ManagedBotMaintenanceCode;active:false;generation:number|null}>;
const maintenanceReport=(code:ManagedBotMaintenanceCode,generation:number|null=null):ManagedBotMaintenanceReport=>Object.freeze({code,active:false,generation});
const VALIDATION_LEAD_MS=5*60*1000;
/** Bounded scheduler-only maintenance of the operator-owned singleton.
 * Requires explicit D1 source, schema and feature opt-in. GET at most once
 * per invocation, plus one refresh POST and validation GET only on trusted
 * HTTP 401 for the exact original row. GET concurrency is harmless; exact
 * CAS fences all state changes and allows at most one mutating refresh.
 * No stale lock takeover or provider retry; aged stamped claims can only
 * be quarantined for explicit re-consent. No tenant credential data.
 */
export async function maintainStoredManagedBotGrant(env:ManagedBotMaintenanceEnv,store:ManagedBotGrantMaintenanceStore,fetcher:typeof fetch=fetch,now=Date.now()):Promise<ManagedBotMaintenanceReport>{
  if(env.TWITCH_MANAGED_BOT_MAINTENANCE_READY!=="enabled"||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE!=="d1")return maintenanceReport("disabled");
  const c=config(env);
  if(!c||!clock(now))return maintenanceReport("configuration_invalid");
  let row:ManagedBotGrantRow|null;
  try{row=await store.read();}catch{return maintenanceReport("storage_unavailable");}
  if(!row)return maintenanceReport("missing_grant");
  if(!isManagedBotGrantRow(row)||row.clientId!==c.clientId||row.botUserId!==c.botId||row.revision>=Number.MAX_SAFE_INTEGER)return maintenanceReport("credential_invalid");
  row=Object.freeze({...row});
  if(row.status!=="ready"){
    // A stamped, abandoned claim may be quarantined after its durable age
    // bound. Never retry its POST, revive its tokens, or mark it ready.
    // Legacy claims require explicit operator reconciliation instead.
    if(row.status==="refreshing"&&await inspectManagedBotRefreshQuarantine(env,row,now)==="stamped"){
      try{if(!await store.compareAndSwapExact(row,Object.freeze({...row,revision:row.revision+1,status:"uncertain"})))return maintenanceReport("storage_conflict",row.generation);}
      catch{return maintenanceReport("storage_uncertain",row.generation);}
    }
    return maintenanceReport("operator_recovery_required",row.generation);
  }
  if(now<row.verifiedAt)return maintenanceReport("configuration_invalid",row.generation);
  if(now===row.verifiedAt||now+VALIDATION_LEAD_MS<row.nextValidationDueAt)return maintenanceReport("not_due",row.generation);
  let tokens:Tokens;
  try{tokens=await open(c,row);}catch{return maintenanceReport("credential_invalid",row.generation);}
  const mutate:ExactMutator=(expected,next)=>store.compareAndSwapExact(expected,next);
  const commit=async(next:ManagedBotGrantRow,code:ManagedBotMaintenanceCode):Promise<ManagedBotMaintenanceReport>=>{
    try{if(!await mutate(row!,next))return maintenanceReport("storage_conflict",row!.generation);}
    catch{return maintenanceReport("storage_uncertain",row!.generation);}
    return maintenanceReport(code,next.generation);
  };
  const live=await verifyManagedBotProfileCredential({TWITCH_CLIENT_ID:c.clientId,TWITCH_MANAGED_BOT_USER_ID:c.botId,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:tokens.accessToken},tokens.profile,fetcher,now);
  if(live.providerUnauthorized)return renewFromRow(c,row,tokens,fetcher,now,mutate,true);
  if(live.code==="provider_unavailable"||live.code==="provider_rate_limited")return maintenanceReport(live.code,row.generation);
  if(live.code==="expires_soon"){
    // Provider confirmed a valid but almost expired token. Never refresh
    // proactively; if early validation detected this, expire the durable
    // readiness immediately while preserving the previous verification time.
    // The next actual 401 may renew the same still-ready generation.
    if(now>=row.nextValidationDueAt)return maintenanceReport("validation_due",row.generation);
    try{
      const next=await seal(c,row.generation,row.revision+1,{...tokens,nextValidationDueAt:now});
      verifiedValidationUpdates.set(next,row);
      return commit(next,"validation_due");
    }catch{return maintenanceReport("storage_unavailable",row.generation);}
  }
  if(live.code!=="verified"||live.expiresAt===null||live.nextValidationDueAt===null){
    // Definitive wrong account/scope or forbidden token must fail closed;
    // a new explicit operator authorization is required, not token refresh.
    return commit(Object.freeze({...row,revision:row.revision+1,status:"reauthorization_required"}),"reauthorization_required");
  }
  // Same credentials, same generation, fresh encrypted timestamps.
  // Never update a newer revision even if the generation did not change.
  let next:ManagedBotGrantRow;
  try{next=await seal(c,row.generation,row.revision+1,{...tokens,verifiedAt:now,expiresAt:live.expiresAt,nextValidationDueAt:live.nextValidationDueAt});}
  catch{return maintenanceReport("storage_unavailable",row.generation);}
  verifiedValidationUpdates.set(next,row);
  return commit(next,"validated");
}
