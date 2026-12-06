import type {Env} from "../../types/env.ts";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access.ts";
import {getCanonicalSiteContext} from "../../core/site-context.ts";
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
    // Keep the existing canonical-site production administration boundary.
    // The operation itself is site scoped; do not unlock other tenants here.
    if(siteId!==getCanonicalSiteContext().siteId||managedRegistrationAvailability(env)!=="ready")return reject(404);
    const url=new URL(request.url),origin=new URL(env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL!).origin;
    if(url.origin!==origin||url.pathname!==MANAGED_MODERATOR_ADMIN_PATH||url.search)return reject(404);
    const actor=await requireSiteAdminAccess(request,env,siteId);
    if(actor instanceof Response)return reject(actor.status);
    if(request.method!=="POST")return reject(405);
    if(request.headers.get("Origin")!==origin||request.headers.get("Sec-Fetch-Site")==="cross-site"||
        !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
    let action:Awaited<ReturnType<typeof readAction>>;
    try{action=await readAction(request);}catch{return reject(400);}
    if(!action)return reject(400);
    const result=await manageCentralBotModerator(env,siteId,actor.id,action);
    const status=["moderator_verified","moderator_missing"].includes(result.code)?200:result.code==="moderator_scope_required"?403:
      ["provider_unavailable","storage_unavailable","role_result_unconfirmed"].includes(result.code)?503:409;
    return Response.json(result,{status,headers});
  }catch{return reject(503);}
}
