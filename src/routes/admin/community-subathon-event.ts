import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context";
import {readSubathonEventAdmin,mutateSubathonEventGrant,readSubathonEventHistory} from "../../core/community-subathon-event-store";
import {validSubathonEventGrantAction,SUBATHON_EVENT_SCOPE,type SubathonEventType} from "../../core/community-subathon-event-policy";
export const SUBATHON_EVENT_ADMIN_PATH="/api/admin/community/subathon-event";
export const SUBATHON_EVENT_HISTORY_PATH="/api/admin/community/subathon-event-history";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request){
 if(!request.body)return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(2048);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),data=JSON.parse(raw);
 if(!data||typeof data!=="object"||Array.isArray(data)||data.confirm!==true||raw!==JSON.stringify(data))return null;
 const {confirm,context,...action}=data;
 return typeof context==="string"&&/^[a-f0-9]{64}$/u.test(context)&&validSubathonEventGrantAction(action)?{action,context}:null;
}
export async function communitySubathonEventRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const u=new URL(request.url);if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||![SUBATHON_EVENT_ADMIN_PATH,SUBATHON_EVENT_HISTORY_PATH].includes(u.pathname)||u.searchParams.size!==1||u.searchParams.getAll("type").length!==1)return reject();
  const type=u.searchParams.get("type") as SubathonEventType;if(!Object.hasOwn(SUBATHON_EVENT_SCOPE,type))return reject();
  const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
  const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof?.host||!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  let result;
  if(u.pathname===SUBATHON_EVENT_HISTORY_PATH){if(request.method!=="GET")return reject(405);result=await readSubathonEventHistory(env,siteId,proof,type);}
  else if(request.method==="GET")result=await readSubathonEventAdmin(env,siteId,proof,type);
  else if(request.method==="POST"){
   if(request.headers.get("Origin")!==u.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
   let parsed:Awaited<ReturnType<typeof parse>>;try{parsed=await parse(request);}catch{return reject(400);}if(!parsed||parsed.action.type!==type)return reject(400);
   result=await mutateSubathonEventGrant(env,siteId,proof,parsed.context,parsed.action);
  }else return reject(405);
  if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  return Response.json(result,{status:result.code==="ok"?200:result.code==="invalid"?400:result.code==="conflict"?409:503,headers});
 }catch{return reject(503);}
}
