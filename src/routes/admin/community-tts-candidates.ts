import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context";
import {readTtsCandidatesAdmin} from "../../core/community-tts-candidates";
export const TTS_CANDIDATES_ADMIN_PATH="/api/admin/community/tts-candidates";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
export async function communityTtsCandidatesRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{const u=new URL(request.url);if(request.method!=="GET"||!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||u.pathname!==TTS_CANDIDATES_ADMIN_PATH||u.search)return reject();const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
 const a=await managedLifecycleActor(request,env,siteId,user.id,true);if(!a?.host||!await managedLifecycleReadAllowed(env,siteId,a))return reject(403);const result=await readTtsCandidatesAdmin(env,siteId,a);if(!await managedLifecycleReadAllowed(env,siteId,a))return reject(403);return Response.json(result,{status:result.code==="ok"?200:503,headers});
 }catch{return reject(503);}
}
