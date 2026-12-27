import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {managedOBSTestReceiptReady,readManagedOBSTestReceiptStatus,recordManagedOBSTestDisplay} from "../../core/managed-obs-test-receipt";

export const MANAGED_OBS_TEST_RECEIPT_ADMIN_PATH="/api/admin/chatbot/managed-obs-test-receipt";
export const MANAGED_OBS_TEST_RECEIPT_PUBLIC_PATH="/api/public/chatbot-overlay-test-receipt";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request){
 if(!request.body)return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(128);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),json=JSON.parse(raw);
 return raw===JSON.stringify(json)?json:null;
}
export async function managedOBSTestReceiptAdminRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const url=new URL(request.url);if(url.protocol!=="https:"||url.pathname!==MANAGED_OBS_TEST_RECEIPT_ADMIN_PATH||url.search||!managedTenantRuntimeAllowed(env,siteId))return reject();
  if(request.method!=="GET")return reject(405);
  if(![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return reject(403);
  const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
  const actor=await managedLifecycleActor(request,env,siteId,user.id,true);if(!actor?.host||!await managedLifecycleReadAllowed(env,siteId,actor))return reject(403);
  const result=await readManagedOBSTestReceiptStatus(env,siteId,actor);
  if(!await managedLifecycleReadAllowed(env,siteId,actor))return reject(403);
  return Response.json(result,{status:result.code==="ok"?200:503,headers});
 }catch{return reject(503);}
}
export async function managedOBSTestReceiptPublicRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const u=new URL(request.url);if(u.protocol!=="https:"||u.pathname!==MANAGED_OBS_TEST_RECEIPT_PUBLIC_PATH||u.search||request.method!=="POST"||request.headers.get("Origin")!==u.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??"")||!managedOBSTestReceiptReady(env,siteId))return reject();
  const auth=request.headers.get("Authorization");if(!auth||!/^Bearer cbov1_[0-9a-f]{64}$/u.test(auth))return reject();
  const body=await parse(request);if(!body)return reject();
  return await recordManagedOBSTestDisplay(env,siteId,auth.slice(7),body)?new Response(null,{status:204,headers}):reject();
 }catch{return reject();}
}
