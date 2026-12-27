import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context";
import {readMediaTransport,mutateMediaTransport,validMediaTransportAction,type MediaTransportAction} from "../../core/community-media-obs-transport";
import {readMediaOBSReportAdmin,mediaOBSReportReady} from "../../core/community-media-obs-report";
export const MEDIA_TRANSPORT_ADMIN_PATH="/api/admin/community/media-obs-transport";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request):Promise<{action:MediaTransportAction;context:string}|null>{
 if(!request.body)return null;const reader=request.body.getReader(),bytes=new Uint8Array(4096);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-offset){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset)),data=JSON.parse(raw);
 if(!data||typeof data!=="object"||Array.isArray(data)||data.confirm!==true||raw!==JSON.stringify(data))return null;
 const {confirm,context,...action}=data;return typeof context==="string"&&/^[a-f0-9]{64}$/u.test(context)&&validMediaTransportAction(action)?{action,context}:null;
}
export async function communityMediaTransportRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{const u=new URL(request.url);if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||u.pathname!==MEDIA_TRANSPORT_ADMIN_PATH||u.search)return reject();
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
 const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof?.host||!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["creator-media-obs-transport-v1",siteId,proof.userId,proof.sessionHash,u.origin]))),context=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
 let result;
 if(request.method==="GET"){result=await readMediaTransport(env,siteId,proof);if(result.code==="ok"&&mediaOBSReportReady(env,siteId)){const report=await readMediaOBSReportAdmin(env,siteId,proof);result={...result,report:report.code==="ok"?report.report??null:null};}}
 else if(request.method==="POST"){
 if(request.headers.get("Origin")!==u.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
 let parsed:Awaited<ReturnType<typeof parse>>;try{parsed=await parse(request);}catch{return reject(400);}if(!parsed)return reject(400);if(parsed.context!==context)return reject(403);
 result=await mutateMediaTransport(env,siteId,proof,parsed.action);
 }else return reject(405);
 if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
 const status=result.code==="ok"?200:result.code==="invalid"?400:result.code==="conflict"?409:result.code==="authorization_changed"?403:503;
 return Response.json(result.code==="ok"?{...result,context}:result,{status,headers});
 }catch{return reject(503);}
}
