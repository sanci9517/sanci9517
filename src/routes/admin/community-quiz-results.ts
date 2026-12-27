import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context";
import {readQuizResult} from "../../core/community-quiz-results";
export const QUIZ_RESULTS_ADMIN_PATH="/api/admin/community/quiz-results";
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reject=(status=404)=>new Response(null,{status,headers});
export async function communityQuizResultsRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{const u=new URL(request.url);if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||u.pathname!==QUIZ_RESULTS_ADMIN_PATH)return reject();
 if(request.method!=="GET")return reject(405);const id=u.searchParams.get("sessionId");
 if(u.searchParams.size!==1||u.searchParams.getAll("sessionId").length!==1||!id||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))return reject(400);
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
 const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof?.host||!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
 const r=await readQuizResult(env,siteId,proof,id);if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
 return Response.json(r,{status:r.code==="ok"?200:r.code==="not_found"?404:r.code==="authorization_changed"?403:503,headers});
 }catch{return reject(503);}
}
