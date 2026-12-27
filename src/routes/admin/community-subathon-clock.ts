import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context";
import {readSubathonClock,readSubathonHistory,mutateSubathonClock,subathonContext,subathonReady} from "../../core/community-subathon-clock-store";
import {validSubathonOperation,type SubathonOperation} from "../../core/community-subathon-clock";
export const SUBATHON_CLOCK_ADMIN_PATH="/api/admin/community/subathon-clock";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request):Promise<{action:SubathonOperation;context:string;requestId:string}|null>{
 if(!request.body)return null;const reader=request.body.getReader(),bytes=new Uint8Array(2048);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),data=JSON.parse(raw);
 if(!data||typeof data!=="object"||Array.isArray(data)||data.confirm!==true||raw!==JSON.stringify(data))return null;
 const {confirm,context,requestId,...action}=data;
 return typeof context==="string"&&/^[a-f0-9]{64}$/u.test(context)&&typeof requestId==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(requestId)&&validSubathonOperation(action)?{action,context,requestId}:null;
}
export async function communitySubathonClockRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
 const u=new URL(request.url);if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||u.pathname!==SUBATHON_CLOCK_ADMIN_PATH||u.search)return reject();
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
 const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof?.host||!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
 if(!subathonReady(env,siteId))return Response.json({code:"disabled"},{status:503,headers});
 if(!["GET","POST"].includes(request.method))return reject(405);
 if(request.method==="POST"&&(request.headers.get("Origin")!==u.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??"")))return reject(403);
 let result=await readSubathonClock(env,siteId,proof);
 if(request.method==="POST"&&result.code==="ok"){
  let parsed:Awaited<ReturnType<typeof parse>>;try{parsed=await parse(request);}catch{return reject(400);}if(!parsed)return reject(400);
  const context=await subathonContext(siteId,proof,result.target,u.origin);if(parsed.context!==context)return reject(403);
  result=await mutateSubathonClock(env,siteId,proof,result.target,parsed.requestId,parsed.action);
 }
 if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
 if(result.code==="ok"){
  const again=await readSubathonClock(env,siteId,proof);if(again.code!=="ok"||again.target.connectionId!==result.target.connectionId||again.target.channelId!==result.target.channelId||again.target.generation!==result.target.generation)return reject(409);
  const context=await subathonContext(siteId,proof,again.target,u.origin);
  return Response.json({code:"ok",context,clock:again.projection},{status:200,headers});
 }
 const status=result.code==="invalid"?400:result.code==="conflict"?409:result.code==="authorization_changed"?403:503;
 return Response.json(result,{status,headers});
 }catch{return reject(503);}
}

export const SUBATHON_HISTORY_ADMIN_PATH="/api/admin/community/subathon-clock-history";
export async function communitySubathonHistoryRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const u=new URL(request.url);if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||u.pathname!==SUBATHON_HISTORY_ADMIN_PATH||u.search)return reject();
  if(request.method!=="GET")return reject(405);
  const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
  const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof?.host||!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  const result=await readSubathonHistory(env,siteId,proof);
  if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  if(result.code!=="ok")return Response.json(result,{status:result.code==="authorization_changed"?403:result.code==="conflict"?409:503,headers});
  const again=await readSubathonClock(env,siteId,proof);
  if(again.code!=="ok"||again.target.connectionId!==result.target.connectionId||again.target.channelId!==result.target.channelId||again.target.generation!==result.target.generation||(again.clock?.version??0)!==result.version)return reject(409);
  return Response.json({code:"ok",context:await subathonContext(siteId,proof,result.target,u.origin),version:result.version,history:result.history},{headers});
 }catch{return reject(503);}
}
