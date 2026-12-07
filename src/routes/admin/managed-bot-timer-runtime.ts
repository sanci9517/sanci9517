import type {Env} from "../../types/env";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {readManagedTimerStatus,activateManagedTimers,pauseManagedTimers} from "../../core/twitch-managed-bot-timer-store";
export const MANAGED_TIMER_RUNTIME_ADMIN_PATH="/api/admin/chatbot/managed-timer-runtime";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
type Action=Readonly<{action:"activate";expectedDraftRevision:number;expectedCommandActivationVersion:number;expectedTimerActivationVersion:number}|{action:"pause";expectedTimerActivationVersion:number}>;
const validVersion=(v:number,minimum=0)=>Number.isSafeInteger(v)&&v>=minimum&&v<=2147483647;
async function readAction(request:Request):Promise<Action|null>{
 if(!request.body)return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(384);let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(value.length>bytes.length-size){void reader.cancel().catch(()=>undefined);return null;}
   bytes.set(value,size);size+=value.length;
  }
 }finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,size));
 // Explicit bounded grammar: caller cannot select site, channel, token or
 // timer identity, omit consent, or inject duplicate object keys.
 const active=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"activate"\s*,\s*"expectedDraftRevision"\s*:\s*([1-9]\d{0,9})\s*,\s*"expectedCommandActivationVersion"\s*:\s*([1-9]\d{0,9})\s*,\s*"expectedTimerActivationVersion"\s*:\s*(0|[1-9]\d{0,9})\s*\}\s*$/u.exec(raw);
 if(active&&validVersion(Number(active[1]),1)&&validVersion(Number(active[2]),1)&&validVersion(Number(active[3])))return {action:"activate",expectedDraftRevision:Number(active[1]),expectedCommandActivationVersion:Number(active[2]),expectedTimerActivationVersion:Number(active[3])};
 const pause=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"pause"\s*,\s*"expectedTimerActivationVersion"\s*:\s*([1-9]\d{0,9})\s*\}\s*$/u.exec(raw);
 return pause&&validVersion(Number(pause[1]),1)?{action:"pause",expectedTimerActivationVersion:Number(pause[1])}:null;
}
export async function managedBotTimerRuntimeRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const url=new URL(request.url);
  if(!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY!=="enabled"||
    url.protocol!=="https:"||url.pathname!==MANAGED_TIMER_RUNTIME_ADMIN_PATH||url.search)return reject();
  const actor=await requireSiteAdminAccess(request,env,siteId);
  if(actor instanceof Response)return reject(actor.status);
  if(request.method==="GET"){
   const proof=await managedLifecycleActor(request,env,siteId,actor.id);if(!proof)return reject(403);
   const result=await readManagedTimerStatus(env,siteId);
   if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
   return Response.json(result,{headers});
  }
  if(request.method!=="POST")return reject(405);
  if(request.headers.get("Origin")!==url.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||
    !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
  let action:Action|null;try{action=await readAction(request);}catch{return reject(400);}
  if(!action)return reject(400);
  const proof=await managedLifecycleActor(request,env,siteId,actor.id);if(!proof)return reject(403);
  const authorization=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"?proof:undefined;
  const now=Date.now();
  const result=await (action.action==="activate"
   ?activateManagedTimers(env,siteId,action.expectedDraftRevision,action.expectedCommandActivationVersion,action.expectedTimerActivationVersion,now,authorization)
   :pauseManagedTimers(env,siteId,action.expectedTimerActivationVersion,now,authorization));
  // Authorization failures from the core carry only a neutral status. Other
  // results may contain revisions, timer IDs or draft issues; never disclose
  // them if the initiating session or tenant role changed during the action.
  if(result.code!=="authorization_changed"&&!await managedLifecycleReadAllowed(env,siteId,proof))return Response.json({code:"authorization_changed"},{status:403,headers});
  const success=action.action==="activate"?result.active:result.code==="paused";
  return Response.json(result,{status:success?200:result.code==="authorization_changed"?403:["storage_unavailable","provider_unavailable"].includes(result.code)?503:409,headers});
 }catch{return reject(503);}
}
