import type { Env } from "../../types/env.ts";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access.ts";
import { getCanonicalSiteContext } from "../../core/site-context.ts";
import {
  managedRegistrationAvailability, readManagedBotRegistrationStatus,
  startManagedBotRegistration, reconcileManagedBotRegistration, recoverManagedBotRegistration
} from "../../core/twitch-managed-bot-registration-service.ts";

export const MANAGED_REGISTRATION_ADMIN_PATH="/api/admin/chatbot/managed-registration";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const reject=(status=404)=>new Response(null,{status,headers});

// The only input permitted is the explicit action and confirmation. No caller
// can select a bot, channel, callback, provider ID, token or proof.
async function readAction(request:Request):Promise<"register"|"reconcile"|"recover"|null>{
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
  const match=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"action"\s*:\s*"(register|reconcile|recover)"\s*\}\s*$/u.exec(raw);
  return match?match[1] as "register"|"reconcile"|"recover":null;
}

export async function managedBotRegistrationRoute(request:Request,env:Env,siteId:string):Promise<Response>{
  try{
    if(siteId!==getCanonicalSiteContext().siteId||managedRegistrationAvailability(env)!=="ready")return reject();
    const url=new URL(request.url),origin=new URL(env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL!).origin;
    if(url.origin!==origin||url.pathname!==MANAGED_REGISTRATION_ADMIN_PATH||url.search)return reject();
    const actor=await requireSiteAdminAccess(request,env,siteId);
    if(actor instanceof Response)return reject(actor.status);
    if(request.method==="GET")return Response.json(await readManagedBotRegistrationStatus(env,siteId),{headers});
    if(request.method!=="POST")return reject(405);
    if(request.headers.get("Origin")!==origin||request.headers.get("Sec-Fetch-Site")==="cross-site"||
      !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
    let action:Awaited<ReturnType<typeof readAction>>;
    try{action=await readAction(request);}catch{return reject(400);}
    if(!action)return reject(400);
    const result=await (action==="register"?startManagedBotRegistration(env,siteId):action==="recover"?recoverManagedBotRegistration(env,siteId):reconcileManagedBotRegistration(env,siteId));
    const status=["registration_pending","provider_enabled","provider_not_enabled","recovered","cancelled"].includes(result.code)?200:
      ["storage_unavailable","provider_unavailable"].includes(result.code)?503:409;
    return Response.json(result,{status,headers});
  }catch{return reject(503);}
}
