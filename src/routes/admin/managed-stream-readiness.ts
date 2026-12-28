import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {readManagedProviderSourceCandidate} from "../../core/twitch-managed-provider-source-store";
import {readManagedProviderOverlayAlert,readManagedProviderOverlayReceiptCount} from "../../core/managed-provider-overlay-alerts";
import {readManagedOBSToken} from "../../core/managed-obs-token";
import {readManagedCommandActivationStatus} from "../../core/twitch-managed-bot-command-activation";
import {managedTimerFeatureReady} from "../../core/twitch-managed-bot-timer-capability";
import {readCurrentManagedRegistration} from "../../core/twitch-managed-bot-registration-store";
import type {ManagedProviderEventType} from "../../core/managed-provider-source-policy";
export const MANAGED_STREAM_READINESS_PATH="/api/admin/chatbot/managed-stream-readiness";
const TYPES=["channel.follow","channel.subscribe","channel.subscription.gift","channel.cheer","channel.raid"] as const satisfies readonly ManagedProviderEventType[];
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
  if(!await managedLifecycleReadAllowed(env,site,actor))return reject(403);
  if(Date.now()-started>15000)return reject(503);
  return Response.json({code:"ok",sources,overlayToken:token.code==="ok"?token.state:token.code==="disabled"?"disabled":"unavailable",
   chat:{localRegistration:reg.ok?(reg.record?.state==="verified"?"verified":reg.record?"not_verified":"absent"):"unavailable",activation:chat.status,activeRevision:chat.active?chat.activeRevision:null},
   timerRuntime:managedTimerFeatureReady(env)&&chat.active?"ready":managedTimerFeatureReady(env)?"not_active":"disabled",
   receipts24h:receiptCount,displayProof:"not_measured",checkedAtMs:Date.now()}, {headers:HEADERS});
 }catch{return reject(503);}
}
