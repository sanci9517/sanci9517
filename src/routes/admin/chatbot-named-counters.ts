import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {isSiteId} from "../../core/site-context";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {readNamedCounters,mutateNamedCounter,validNamedCounterId,validNamedCounterMutation,type NamedCounterMutation} from "../../core/chatbot-named-counters";
export const NAMED_COUNTER_ADMIN_PATH="/api/admin/chatbot/named-counters";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
async function parse(request:Request):Promise<NamedCounterMutation|null>{
 if(!request.body)return null;
 const r=request.body.getReader(),bytes=new Uint8Array(512);let offset=0;
 try{for(;;){const {done,value}=await r.read();if(done)break;if(value.length>bytes.length-offset){void r.cancel().catch(()=>undefined);return null;}bytes.set(value,offset);offset+=value.length;}}finally{r.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,offset));
 // Fixed exact grammar; no duplicate keys, no escaped identifiers, no actor/site
 // supplied by the caller, no unbounded numeric or arbitrary JSON evaluation.
 const match=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"operation"\s*:\s*"(create|set|add|sub|reset|archive|restore)"\s*,\s*"counterId"\s*:\s*"([a-z][a-z0-9_-]{0,39})"\s*,\s*"expectedRevision"\s*:\s*(0|[1-9]\d{0,9})\s*,\s*"requestId"\s*:\s*"([a-f0-9-]{36})"(?:\s*,\s*"value"\s*:\s*(-?(?:0|[1-9]\d{0,9})))?\s*\}\s*$/u.exec(raw);
 if(!match)return null;
 const a={operation:match[1],counterId:match[2],expectedRevision:Number(match[3]),requestId:match[4],...(match[5]===undefined?{}:{value:Number(match[5])})};
 return validNamedCounterMutation(a)?a:null;
}
export async function namedCounterRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const url=new URL(request.url);
  if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||url.protocol!=="https:"||url.pathname!==NAMED_COUNTER_ADMIN_PATH)return reject();
  const user=await requireSiteAdminAccess(request,env,siteId);
  if(user instanceof Response)return reject(user.status);
  const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof)return reject(403);
  let result;
  if(request.method==="GET"){
   const counter=url.searchParams.get("counter");
   if(url.searchParams.size!==0&&(url.searchParams.size!==1||!validNamedCounterId(counter)))return reject(400);
   result=await readNamedCounters(env,siteId,proof,counter??undefined);
  }else if(request.method==="POST"){
   if(url.search||request.headers.get("Origin")!==url.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
   let action:NamedCounterMutation|null;try{action=await parse(request);}catch{return reject(400);}if(!action)return reject(400);
   result=await mutateNamedCounter(env,siteId,proof,action);
  }else return reject(405);
  if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  const status=result.code==="ok"?200:result.code==="invalid"?400:result.code==="conflict"?409:result.code==="limit_reached"?429:result.code==="authorization_changed"?403:503;
  return Response.json(result,{status,headers});
 }catch{return reject(503);}
}
