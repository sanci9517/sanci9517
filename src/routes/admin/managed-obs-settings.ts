import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {managedOBSSettingsReady,readManagedOBSSettings,saveManagedOBSSettings,normalizeManagedOBSSettingsMutation} from "../../core/managed-obs-settings";
export const MANAGED_OBS_SETTINGS_ADMIN_PATH="/api/admin/chatbot/managed-obs-settings";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request){
 if(!request.body)return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(768);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),json=JSON.parse(raw);
 return raw===JSON.stringify(json)?normalizeManagedOBSSettingsMutation(json):null;
}
export async function managedOBSSettingsAdminRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const url=new URL(request.url);if(url.protocol!=="https:"||url.pathname!==MANAGED_OBS_SETTINGS_ADMIN_PATH||url.search||!managedTenantRuntimeAllowed(env,siteId))return reject();
  const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
  const actor=await managedLifecycleActor(request,env,siteId,user.id,true);if(!actor?.host||!await managedLifecycleReadAllowed(env,siteId,actor))return reject(403);
  let result;
  if(request.method==="GET"&&[null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))result=await readManagedOBSSettings(env,siteId,actor);
  else if(request.method==="GET")return reject(403);
  else if(request.method==="POST"){
   if(!managedOBSSettingsReady(env,siteId)||request.headers.get("Origin")!==url.origin||!["same-origin","none",null].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
   let body;try{body=await parse(request);}catch{return reject(400);}if(!body)return reject(400);
   result=await saveManagedOBSSettings(env,siteId,actor,body);
  }else return reject(405);
  if(!await managedLifecycleReadAllowed(env,siteId,actor))return reject(403);
  return Response.json(result,{status:result.code==="ok"||result.code==="accepted"?200:result.code==="uncertain"||result.code==="conflict"?409:503,headers});
 }catch{return reject(503);}
}
