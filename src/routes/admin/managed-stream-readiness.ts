import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {readManagedProviderSourceCandidate} from "../../core/twitch-managed-provider-source-store";
import {readManagedProviderOverlayAlert,readManagedProviderOverlayReceiptCount} from "../../core/managed-provider-overlay-alerts";
import {readManagedOBSToken} from "../../core/managed-obs-token";
import {readManagedCommandActivationStatus,managedCommandRuntimeAvailability,managedCommandBindingMatches} from "../../core/twitch-managed-bot-command-activation";
import {managedTimerFeatureReady} from "../../core/twitch-managed-bot-timer-capability";
import {readCurrentManagedRegistration,isManagedRegistrationCorrelationComplete} from "../../core/twitch-managed-bot-registration-store";
import {managedStreamFlowFlag,managedStreamRuleReady,type ManagedStreamType} from "../../core/twitch-managed-bot-stream-rules";
import type {ManagedProviderEventType} from "../../core/managed-provider-source-policy";
export const MANAGED_STREAM_READINESS_PATH="/api/admin/chatbot/managed-stream-readiness";
const TYPES=["channel.follow","channel.subscribe","channel.subscription.gift","channel.cheer","channel.raid"] as const satisfies readonly ManagedProviderEventType[];
const NATIVE_TYPES=["stream.online","stream.offline"] as const satisfies readonly ManagedStreamType[];
type NativeState="ready"|"disabled"|"registration_not_ready"|"dependency_not_verified"|"unavailable";
const nativeRows=(state:NativeState)=>NATIVE_TYPES.map(type=>({type,state}));
/** Own local dependency readiness: this is not a release, a provider
 * subscription lookup, or proof of a chat send. Five OBS grants are unrelated. */
async function nativeChatFlowReadiness(env:Env,site:string,draftRevision:number,initial:Awaited<ReturnType<typeof readCurrentManagedRegistration>>){
 const revision=Number.isSafeInteger(draftRevision)&&draftRevision>0?draftRevision:null;
 const unavailable=()=>({draftRevision:revision,rows:nativeRows("unavailable")});
 try{
  if(!managedStreamFlowFlag(env)||managedCommandRuntimeAvailability(env)==="disabled")return {draftRevision:revision,rows:nativeRows("disabled")};
  if(managedCommandRuntimeAvailability(env)!=="ready"||!initial.ok)return unavailable();
  const r=initial.record;
  if(!r||r.siteId!==site||r.state!=="verified"||!managedCommandBindingMatches(env,r)||!await isManagedRegistrationCorrelationComplete(env.DB,r))return {draftRevision:revision,rows:nativeRows("registration_not_ready")};
  const rows=await Promise.all(NATIVE_TYPES.map(async type=>({type,state:await managedStreamRuleReady(env,site,r.channelUserId,r.channelConnectionId,type)?"ready" as const:"dependency_not_verified" as const})));
  const current=await readCurrentManagedRegistration(env.DB,site);
  if(!current.ok||!current.record||JSON.stringify(current.record)!==JSON.stringify(r)||!managedStreamFlowFlag(env)||managedCommandRuntimeAvailability(env)!=="ready"||!managedCommandBindingMatches(env,r)||!await isManagedRegistrationCorrelationComplete(env.DB,r))return unavailable();
  // Recheck each positive sample at the final fence; a changing native
  // proof/schema may not make a historical result appear ready.
  for(const row of rows)if(row.state==="ready"&&!await managedStreamRuleReady(env,site,r.channelUserId,r.channelConnectionId,row.type))row.state="dependency_not_verified";
  const final=await readCurrentManagedRegistration(env.DB,site);
  if(!final.ok||!final.record||JSON.stringify(final.record)!==JSON.stringify(r)||!await isManagedRegistrationCorrelationComplete(env.DB,r)||!managedStreamFlowFlag(env)||managedCommandRuntimeAvailability(env)!=="ready")return unavailable();
  return {draftRevision:revision,rows};
 }catch{return unavailable();}
}
const HEADERS={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers:HEADERS});
/** BR-18/OBS-008: authenticated manual local readiness projection. No
 * provider API calls or writes, secret/context/actor/raw config or names. A
 * source can be matched and still have no natural event/display evidence. */
export async function managedStreamReadinessRoute(request:Request,env:Env,site:string):Promise<Response>{
 try{
  const url=new URL(request.url);if(url.protocol!=="https:"||url.pathname!==MANAGED_STREAM_READINESS_PATH||url.search||!managedTenantRuntimeAllowed(env,site))return reject();
  if(request.method!=="GET")return reject(405);
  if(![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return reject(403);
  const user=await requireSiteAdminAccess(request,env,site);if(user instanceof Response)return reject(user.status);
  const actor=await managedLifecycleActor(request,env,site,user.id,true);if(!actor?.host||!await managedLifecycleReadAllowed(env,site,actor))return reject(403);
  const started=Date.now();
  // Five fixed own source reads, independently verified and never sent to
  // Twitch. A failed gate does not erase the other diagnostic rows.
  const sources=[];
  for(const type of TYPES){
   const source=await readManagedProviderSourceCandidate(env,site,actor,type);
   if(source.code!=="ok"){sources.push({type,state:source.code==="disabled"?"disabled":"unavailable",sourceActive:null,alertActive:null});continue;}
   const alert=await readManagedProviderOverlayAlert(env,site,actor,type);
   sources.push({type,state:source.state,sourceActive:source.active,alertActive:alert?.active??null});
  }
  const token=await readManagedOBSToken(env,site,actor),chat=await readManagedCommandActivationStatus(env,site),reg=await readCurrentManagedRegistration(env.DB,site);
  const receiptCount=await readManagedProviderOverlayReceiptCount(env,site,actor,Date.now());
  let nativeChatFlows=await nativeChatFlowReadiness(env,site,chat.draftRevision,reg);
  // Before publishing an advisory positive, independently fence the saved
  // revision; a concurrent save cannot borrow a previous revision's sample.
  try{
   const finalDraft=await env.DB.prepare("SELECT c.draft_revision AS revision FROM chatbot_configs c JOIN sites s ON s.id=c.site_id AND s.status='active' WHERE c.site_id=?").bind(site).first<{revision:number}>();
   const finalRevision=Number.isSafeInteger(finalDraft?.revision)&&finalDraft!.revision>0?finalDraft!.revision:null;
   if(finalRevision!==nativeChatFlows.draftRevision)nativeChatFlows={draftRevision:finalRevision,rows:nativeRows("unavailable")};
  }catch{nativeChatFlows={draftRevision:null,rows:nativeRows("unavailable")};}
  if(!await managedLifecycleReadAllowed(env,site,actor))return reject(403);
  if(Date.now()-started>15000)return reject(503);
  return Response.json({code:"ok",sources,overlayToken:token.code==="ok"?token.state:token.code==="disabled"?"disabled":"unavailable",
   chat:{localRegistration:reg.ok?(reg.record?.state==="verified"?"verified":reg.record?"not_verified":"absent"):"unavailable",activation:chat.status,activeRevision:chat.active?chat.activeRevision:null},
   timerRuntime:managedTimerFeatureReady(env)&&chat.active?"ready":managedTimerFeatureReady(env)?"not_active":"disabled",
   nativeChatFlows,receipts24h:receiptCount,displayProof:"not_measured",checkedAtMs:Date.now()}, {headers:HEADERS});
 }catch{return reject(503);}
}
