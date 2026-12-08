import type {Env} from "../../types/env.ts";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context.ts";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access.ts";
import {readManagedCommandActivationStatus,activateManagedCommands,pauseManagedCommands} from "../../core/twitch-managed-bot-command-activation.ts";

export const MANAGED_COMMAND_RUNTIME_ADMIN_PATH="/api/admin/chatbot/managed-command-runtime";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
type Action=Readonly<{action:"activate";expectedDraftRevision:number;expectedActivationVersion:number;confirmedModerationDelete?:true}|{action:"pause";expectedActivationVersion:number}>;
const validVersion=(v:number,minimum=0)=>Number.isSafeInteger(v)&&v>=minimum&&v<=2147483647;
async function readAction(request:Request):Promise<Action|null>{
 if(!request.body)return null;
 const reader=request.body.getReader(),bytes=new Uint8Array(256);let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(value.length>bytes.length-size){void reader.cancel().catch(()=>undefined);return null;}
   bytes.set(value,size);size+=value.length;
  }
 }finally{reader.releaseLock();}
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,size));
 // Explicit bounded grammar eliminates duplicate keys and caller-selected IDs.
 const activate=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"activate"\s*,\s*"expectedDraftRevision"\s*:\s*([1-9]\d{0,9})\s*,\s*"expectedActivationVersion"\s*:\s*(0|[1-9]\d{0,9})\s*\}\s*$/u.exec(raw);
 if(activate&&validVersion(Number(activate[1]),1)&&validVersion(Number(activate[2])))return {action:"activate",expectedDraftRevision:Number(activate[1]),expectedActivationVersion:Number(activate[2])};
 const moderation=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"activate"\s*,\s*"expectedDraftRevision"\s*:\s*([1-9]\d{0,9})\s*,\s*"expectedActivationVersion"\s*:\s*(0|[1-9]\d{0,9})\s*,\s*"confirmedModerationDelete"\s*:\s*true\s*\}\s*$/u.exec(raw);
 if(moderation&&validVersion(Number(moderation[1]),1)&&validVersion(Number(moderation[2])))return {action:"activate",expectedDraftRevision:Number(moderation[1]),expectedActivationVersion:Number(moderation[2]),confirmedModerationDelete:true};
 const pause=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"pause"\s*,\s*"expectedActivationVersion"\s*:\s*([1-9]\d{0,9})\s*\}\s*$/u.exec(raw);
 if(pause&&validVersion(Number(pause[1]),1))return {action:"pause",expectedActivationVersion:Number(pause[1])};
 return null;
}
export async function managedBotCommandRuntimeRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 // The production site router resolved the active site/host before this
 // route; a stale/disabled grant must not prevent a site's admin from pausing.
 try{
  const url=new URL(request.url);
  if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||
    url.protocol!=="https:"||url.pathname!==MANAGED_COMMAND_RUNTIME_ADMIN_PATH||url.search)return reject();
  const actor=await requireSiteAdminAccess(request,env,siteId);
  if(actor instanceof Response)return reject(actor.status);
  if(request.method==="GET"){
   const proof=await managedLifecycleActor(request,env,siteId,actor.id,true);if(!proof)return reject(403);
   const result=await readManagedCommandActivationStatus(env,siteId);
   if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
   return Response.json(result,{headers});
  }
  if(request.method!=="POST")return reject(405);
  if(request.headers.get("Origin")!==url.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||
    !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
  let action:Action|null;try{action=await readAction(request);}catch{return reject(400);}
  if(!action)return reject(400);
  const proof=await managedLifecycleActor(request,env,siteId,actor.id,true);if(!proof)return reject(403);
  const authorization=proof;
  const now=Date.now();
  const result=await (action.action==="activate"
    ?activateManagedCommands(env,siteId,action.expectedDraftRevision,action.expectedActivationVersion,now,authorization,action.confirmedModerationDelete===true)
    :pauseManagedCommands(env,siteId,action.expectedActivationVersion,now,authorization));
  // Authorization failures from the core carry only a neutral status. Other
  // results may contain revisions, timer IDs or draft issues; never disclose
  // them if the initiating session or tenant role changed during the action.
  if(result.code==="authorization_changed"||!await managedLifecycleReadAllowed(env,siteId,proof))return Response.json({code:"authorization_changed"},{status:403,headers});
  const success=action.action==="activate"?result.active:result.code==="paused";
  const status=success?200:result.code==="authorization_changed"?403:["storage_unavailable","provider_unavailable"].includes(result.code)?503:409;
  return Response.json(result,{status,headers});
 }catch{return reject(503);}
}
