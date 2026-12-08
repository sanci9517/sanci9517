import type { Env } from "../../types/env.ts";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access.ts";
import { getCanonicalSiteContext } from "../../core/site-context.ts";
import { beginManagedOperatorOAuth,completeManagedOperatorOAuth,operatorOAuthConfig,operatorSetupDetails,readManagedOperatorState,quarantineManagedOperatorRefresh,MANAGED_OPERATOR_CONNECT,MANAGED_OPERATOR_CALLBACK } from "../../core/twitch-managed-bot-operator-oauth.ts";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const reject=(status=404)=>new Response(null,{status,headers});
export async function managedBotOperatorRoute(request:Request,env:Env,siteId:string):Promise<Response>{
  const config=operatorOAuthConfig(env),url=new URL(request.url);
  const setup=operatorSetupDetails(env);
  // Stage metadata is visible only to the exact operator on the canonical
  // origin. Until both OAuth/schema gates pass, no write or callback is allowed.
  if(!setup||siteId!==getCanonicalSiteContext().siteId||url.origin!==setup.origin)return reject();
  if(!config&&(url.pathname!==MANAGED_OPERATOR_CONNECT||request.method!=="GET"))return reject();
  try{
    const actor=await requireSiteAdminAccess(request,env,siteId);
    if(actor instanceof Response||actor.id!==setup.actor)return reject();
    const proof=await managedLifecycleActor(request,env,siteId,actor.id,true);if(!proof)return reject();
    const stillAuthorized=()=>managedLifecycleReadAllowed(env,siteId,proof);
    if(!await stillAuthorized())return reject();
    if(!config)return Response.json({state:"setup_staged",botUserId:setup.botUserId,redirectUri:setup.redirectUri,oauthEnabled:false},{headers});
    if(url.pathname===MANAGED_OPERATOR_CONNECT){
      if(request.method==="GET"){
        const result=await readManagedOperatorState(env);if(!await stillAuthorized())return reject();
        return Response.json(result,{headers});
      }
      if(request.method!=="POST")return reject(405);
      if(request.headers.get("Origin")!==config.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))||
         !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??""))return reject(403);
      // A tiny exact confirmation body; reject extra inputs including account IDs.
      if(!request.body)return reject(400);
      const reader=request.body.getReader(),bytes=new Uint8Array(128);let size=0;
      try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.length>bytes.length-size){void reader.cancel().catch(()=>undefined);return reject(400);}bytes.set(value,size);size+=value.length;}}finally{reader.releaseLock();}
      const body=new TextDecoder().decode(bytes.subarray(0,size));
      const initial=/^\s*\{\s*"confirm"\s*:\s*true\s*\}\s*$/u.test(body);
      const recovery=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"mode"\s*:\s*"reauthorize"\s*\}\s*$/u.test(body);
      const enable=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"mode"\s*:\s*"enable_moderation"\s*\}\s*$/u.test(body);
      const disable=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"mode"\s*:\s*"disable_moderation"\s*\}\s*$/u.test(body);
      const quarantine=/^\s*\{\s*"confirm"\s*:\s*true\s*,\s*"mode"\s*:\s*"quarantine_refresh"\s*,\s*"proof"\s*:\s*"([A-Za-z0-9_-]{43})"\s*\}\s*$/u.exec(body);
      if(body.length>128||(!initial&&!recovery&&!enable&&!disable&&!quarantine))return reject(400);
      if(!await stillAuthorized())return reject();
      if(quarantine){
        const result=await quarantineManagedOperatorRefresh(env,actor.id,quarantine[1],Date.now(),proof);
        if(!await stillAuthorized())return reject();
        return Response.json(result,{status:result.code==="quarantined"?200:result.code==="unavailable"?503:409,headers});
      }
      const result=await beginManagedOperatorOAuth(env,actor.id,Date.now(),enable?"enable_moderation":disable?"disable_moderation":recovery?"reauthorize":"initial",proof);
      if(!await stillAuthorized())return reject();
      return Response.json(result,{status:result.code==="authorization_required"?200:result.code==="unavailable"?503:409,headers});
    }
    if(url.pathname===MANAGED_OPERATOR_CALLBACK){
      if(request.method!=="GET")return reject(405);
      const states=url.searchParams.getAll("state"),codes=url.searchParams.getAll("code");
      const result=states.length===1&&codes.length===1&&!url.searchParams.has("error")
        ?await completeManagedOperatorOAuth(env,actor.id,states[0],codes[0],fetch,Date.now(),proof):"failed";
      if(!await stillAuthorized())return reject();
      return new Response(null,{status:303,headers:{...headers,Location:"/admin/chatbot?managed_operator="+result}});
    }
    return reject();
  }catch{return reject(503);}
}
