import type { Env } from "../../types/env.ts";
import {managedLifecycleActor,managedLifecycleReadAllowed,type ManagedLifecycleActor} from "../../core/twitch-managed-bot-admin-authorization";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access.ts";
import {resolvedRequestSite,resolveRequestSite} from "../../core/site-domain.ts";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy.ts";
import {
  managedRegistrationAvailability, readManagedBotRegistrationStatus,
  startManagedBotRegistration, reconcileManagedBotRegistration, recoverManagedBotRegistration
} from "../../core/twitch-managed-bot-registration-service.ts";
import {manageCentralBotModerator} from "../../core/twitch-managed-bot-moderator.ts";
import {readManagedRegistrationCorrelation} from "../../core/twitch-managed-bot-registration-store.ts";

export const MANAGED_REGISTRATION_ADMIN_PATH="/api/admin/chatbot/managed-registration";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const reject=(status=404)=>new Response(null,{status,headers});

// The only input permitted is the explicit action and confirmation. No caller
// can select a bot, channel, callback, provider ID, token or proof.
async function readAction(request:Request):Promise<"register"|"reconcile"|"recover"|"connect"|null>{
  if(!request.body)return null;
  const reader=request.body.getReader(),bytes=new Uint8Array(128);let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      if(value.length>bytes.length-size){void reader.cancel().catch(()=>undefined);return null;}
      bytes.set(value,size);size+=value.length;
    }
  }finally{reader.releaseLock();}
  const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,size));
  // Exact grammar also rejects duplicate keys, arbitrary fields and arrays.
  const match=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"(register|reconcile|recover|connect)"\s*\}\s*$/u.exec(raw);
  return match?match[1] as "register"|"reconcile"|"recover"|"connect":null;
}

/** One explicitly confirmed setup action. Never activates the bot, never
 * retries a submitted EventSub create, and never grants another user's role.
 * A fresh moderator verification is bound to the exact channel/operator
 * credential snapshot through the complete subsequent registration flow. */
async function connectManagedBot(env:Env,siteId:string,actor:ManagedLifecycleActor,authorized:()=>Promise<boolean>){
  const current=await readManagedBotRegistrationStatus(env,siteId);
  // Only a new registration or an already correlated verified registration
  // is eligible. A pending/ambiguous/recovery-required row is left untouched.
  if(current.code!=="not_registered"&&current.code!=="reconcile_required")return {...current,moderatorVerified:false};
  const probes=await readManagedRegistrationCorrelation(env.DB,siteId,crypto.randomUUID());
  if(!probes.ok||probes.evidence)return {code:"storage_unavailable",phase:"none",active:false,moderatorVerified:false};
  if(!await authorized())return {code:"connection_changed",phase:"none",active:false,moderatorVerified:false};
  let roleCurrent:(()=>Promise<boolean>)|undefined;
  const role=await manageCentralBotModerator(env,siteId,actor.userId,"grant",authorized,actor,proof=>{roleCurrent=proof;});
  if(role.code!=="moderator_verified"||!roleCurrent)return {code:role.code,phase:current.phase,active:false,moderatorVerified:false,canGrant:role.canGrant};
  const guard=async()=>await authorized()&&await roleCurrent!();
  if(!await guard())return {code:"connection_changed",phase:"none",active:false,moderatorVerified:false};
  const result=await (current.code==="not_registered"?
    startManagedBotRegistration(env,siteId,Date.now(),guard,actor):
    reconcileManagedBotRegistration(env,siteId,Date.now(),guard,actor));
  return {...result,moderatorVerified:await guard(),canGrant:role.canGrant};
}
export async function managedBotRegistrationRoute(request:Request,env:Env,siteId:string):Promise<Response>{
  try{
    if(!managedTenantRuntimeAllowed(env,siteId)||managedRegistrationAvailability(env)!=="ready")return reject();
    const url=new URL(request.url),origin=url.origin;
    if(url.protocol!=="https:"||url.pathname!==MANAGED_REGISTRATION_ADMIN_PATH||url.search)return reject();
    const tenant=resolvedRequestSite(request,env)??await resolveRequestSite(request,env);
    if(!tenant||tenant.siteId!==siteId)return reject();
    const actor=await requireSiteAdminAccess(request,env,siteId);
    if(actor instanceof Response)return reject(actor.status);
    if(request.method==="GET"){
      const proof=await managedLifecycleActor(request,env,siteId,actor.id,true);if(!proof)return reject(403);
      const result=await readManagedBotRegistrationStatus(env,siteId);
      if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
      return Response.json(result,{headers});
    }
    if(request.method!=="POST")return reject(405);
    if(request.headers.get("Origin")!==origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||
      !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
    let action:Awaited<ReturnType<typeof readAction>>;
    try{action=await readAction(request);}catch{return reject(400);}
    if(!action)return reject(400);
    const proof=await managedLifecycleActor(request,env,siteId,actor.id,true);if(!proof)return reject(403);
    const authorization=proof;
    const stillAuthorized=()=>managedLifecycleReadAllowed(env,siteId,proof);
    if(!await stillAuthorized())return reject(403);
    const result=await (action==="connect"?connectManagedBot(env,siteId,authorization,stillAuthorized):action==="register"?startManagedBotRegistration(env,siteId,Date.now(),stillAuthorized,authorization):action==="recover"?recoverManagedBotRegistration(env,siteId,Date.now(),stillAuthorized,authorization):reconcileManagedBotRegistration(env,siteId,Date.now(),stillAuthorized,authorization));
    // Already-issued provider evidence must remain durable, but a revoked
    // browser is no longer entitled to receive its resulting private status.
    if(!await stillAuthorized())return Response.json({code:"connection_changed",phase:"none",active:false},{status:403,headers});
    const status=["registration_pending","provider_enabled","provider_not_enabled","recovered","cancelled"].includes(result.code)?200:
      result.code==="moderator_scope_required"?403:["storage_unavailable","provider_unavailable","role_result_unconfirmed"].includes(result.code)?503:409;
    return Response.json(result,{status,headers});
  }catch{return reject(503);}
}
