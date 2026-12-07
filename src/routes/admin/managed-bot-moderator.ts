import type {Env} from "../../types/env.ts";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access.ts";
import {resolvedRequestSite,resolveRequestSite} from "../../core/site-domain.ts";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy.ts";
import {managedRegistrationAvailability} from "../../core/twitch-managed-bot-registration-service.ts";
import {manageCentralBotModerator} from "../../core/twitch-managed-bot-moderator.ts";

export const MANAGED_MODERATOR_ADMIN_PATH="/api/admin/chatbot/managed-moderator";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const reject=(status:number)=>new Response(null,{status,headers});
async function readAction(request:Request):Promise<"check"|"grant"|null>{
  if(!request.body)return null;
  const reader=request.body.getReader(),bytes=new Uint8Array(128);let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-size){void reader.cancel().catch(()=>undefined);return null;}bytes.set(value,size);size+=value.length;}}
  finally{reader.releaseLock();}
  const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,size));
  const match=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"(check|grant)"\s*\}\s*$/u.exec(raw);
  return match?match[1] as "check"|"grant":null;
}
export async function managedBotModeratorRoute(request:Request,env:Env,siteId:string):Promise<Response>{
  try{
    if(!managedTenantRuntimeAllowed(env,siteId)||managedRegistrationAvailability(env)!=="ready")return reject(404);
    const url=new URL(request.url),origin=url.origin;
    if(url.protocol!=="https:"||url.pathname!==MANAGED_MODERATOR_ADMIN_PATH||url.search)return reject(404);
    const tenant=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);
    if(!tenant||tenant.siteId!==siteId)return reject(404);
    const actor=await requireSiteAdminAccess(request,env,siteId);
    if(actor instanceof Response)return reject(actor.status);
    if(request.method!=="POST")return reject(405);
    if(request.headers.get("Origin")!==origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||
        !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
    let action:Awaited<ReturnType<typeof readAction>>;
    try{action=await readAction(request);}catch{return reject(400);}
    if(!action)return reject(400);
    const proof=await managedLifecycleActor(request,env,siteId,actor.id);if(!proof)return reject(403);
    const authorization=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"?proof:undefined;
    const stillAuthorized=()=>managedLifecycleReadAllowed(env,siteId,proof);
    if(!await stillAuthorized())return reject(403);
    const result=await manageCentralBotModerator(env,siteId,actor.id,action,stillAuthorized,authorization);
    // Already-issued provider evidence must remain durable, but a revoked
    // browser is no longer entitled to receive its resulting private status.
    if(!await stillAuthorized())return Response.json({code:"connection_changed",canGrant:false},{status:403,headers});
    const status=["moderator_verified","moderator_missing"].includes(result.code)?200:result.code==="moderator_scope_required"?403:
      ["provider_unavailable","storage_unavailable","role_result_unconfirmed"].includes(result.code)?503:409;
    return Response.json(result,{status,headers});
  }catch{return reject(503);}
}
