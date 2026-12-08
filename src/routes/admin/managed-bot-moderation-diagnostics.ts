import type {Env} from '../../types/env';
import {managedLifecycleActor,managedLifecycleReadAllowed} from '../../core/twitch-managed-bot-admin-authorization';
import {managedTenantRuntimeAllowed} from '../../core/twitch-managed-bot-tenant-policy';
import {requireSiteAdminAccess} from '../../core/auth/schedule-editor-access';
import {readManagedModerationDiagnostics} from '../../core/twitch-managed-bot-moderation-diagnostics';
export const MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH='/api/admin/chatbot/managed-moderation-diagnostics';
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
const reject=(status=404)=>new Response(null,{status,headers});
/** The tenant request host has already been resolved upstream; no browser-selected
 * tenant, channel, token, or identifier can select another ledger. */
export async function managedBotModerationDiagnosticsRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{
  const url=new URL(request.url);
  if(!managedTenantRuntimeAllowed(env,siteId)||url.protocol!=='https:'||url.pathname!==MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH||url.search)return reject();
  const actor=await requireSiteAdminAccess(request,env,siteId);
  if(actor instanceof Response)return reject(actor.status);
  if(request.method!=='GET')return reject(405);
  const proof=await managedLifecycleActor(request,env,siteId,actor.id,true);if(!proof)return reject(403);
  const result=await readManagedModerationDiagnostics(env,siteId);
  if(!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
  return Response.json(result,{status:result.code==='storage_unavailable'?503:result.code==='invalid'?400:200,headers});
 }catch{return reject(503);}
}
