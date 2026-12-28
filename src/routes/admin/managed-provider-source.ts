import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context";
import {MANAGED_PROVIDER_SOURCE_SCOPE,type ManagedProviderEventType,managedProviderTypeReady} from "../../core/managed-provider-source-policy";
import {readManagedProviderSourceCandidate,createManagedProviderSource,reconcileManagedProviderSource,deleteManagedProviderSource} from "../../core/twitch-managed-provider-source-store";
import {readManagedProviderOverlayAlert,mutateManagedProviderOverlayAlert} from "../../core/managed-provider-overlay-alerts";
export const MANAGED_PROVIDER_SOURCE_ADMIN_PATH="/api/admin/chatbot/managed-provider-source";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request,type:ManagedProviderEventType){
 if(!request.body)return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(1024);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),data=JSON.parse(raw);
 if(!data||typeof data!=="object"||Array.isArray(data)||raw!==JSON.stringify(data)||Object.keys(data).sort().join(",")!=="action,confirm,context,type"||data.type!==type||data.confirm!==true||typeof data.context!=="string"||!/^[a-f0-9]{64}$/u.test(data.context)||!["create","reconcile","delete","alert-enable","alert-disable"].includes(data.action))return null;
 return data as {action:"create"|"reconcile"|"delete"|"alert-enable"|"alert-disable";confirm:true;context:string;type:ManagedProviderEventType};
}
export async function managedProviderSourceAdminRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const u=new URL(request.url);if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||u.pathname!==MANAGED_PROVIDER_SOURCE_ADMIN_PATH||u.searchParams.size!==1||u.searchParams.getAll("type").length!==1)return reject();
  const type=u.searchParams.get("type") as ManagedProviderEventType;if(!Object.hasOwn(MANAGED_PROVIDER_SOURCE_SCOPE,type)||type==="channel.raid"&&!managedProviderTypeReady(env,type))return reject();
  const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
  const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof?.host||!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  let result;
  if(request.method==="GET"){
   const source=await readManagedProviderSourceCandidate(env,siteId,proof,type);
   const alert=source.code==="ok"&&env.TWITCH_MANAGED_PROVIDER_OVERLAY_READY==="enabled"?await readManagedProviderOverlayAlert(env,siteId,proof,type):null;
   result=alert?{...source,alert}:source;
  }
  else if(request.method==="POST"){
   if(request.headers.get("Origin")!==u.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
   let action:Awaited<ReturnType<typeof parse>>;try{action=await parse(request,type);}catch{return reject(400);}if(!action)return reject(400);
   if(action.action==="alert-enable"||action.action==="alert-disable")result=await mutateManagedProviderOverlayAlert(env,siteId,proof,type,action.context,action.confirm,action.action==="alert-enable");
   else{
    const fn=action.action==="create"?createManagedProviderSource:action.action==="reconcile"?reconcileManagedProviderSource:deleteManagedProviderSource;
    result=await fn(env,siteId,proof,type,action.context,action.confirm);
   }
  }else return reject(405);
  if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  return Response.json(result,{status:result.code==="ok"||result.code==="accepted"?200:result.code==="uncertain"?409:503,headers});
 }catch{return reject(503);}
}
