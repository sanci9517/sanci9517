import type {Env} from "../../types/env";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {managedLifecycleActor,managedLifecycleReadAllowed} from "../../core/twitch-managed-bot-admin-authorization";
import {managedTenantRuntimeAllowed} from "../../core/twitch-managed-bot-tenant-policy";
import {isSiteId} from "../../core/site-context";
import {servePrivatePlaybackMedia,mediaPlaybackStreamReady} from "../../core/community-media-playback-stream";
export const MEDIA_PLAYBACK_STREAM_ADMIN_PATH="/api/admin/community/media-playback-file";
const reject=(status=404)=>new Response(null,{status,headers:{"Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"}});
export async function communityMediaPlaybackStreamRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 try{const u=new URL(request.url);if(!isSiteId(siteId)||!managedTenantRuntimeAllowed(env,siteId)||u.protocol!=="https:"||u.pathname!==MEDIA_PLAYBACK_STREAM_ADMIN_PATH||!mediaPlaybackStreamReady(env,siteId))return reject();
 if(!["GET","HEAD"].includes(request.method))return reject(405);const raw=u.searchParams.get("version");
 if(u.searchParams.size!==1||u.searchParams.getAll("version").length!==1||!raw||!/^([1-9]\d{0,2}|1000)$/u.test(raw))return reject(400);
 const origin=request.headers.get("Origin");if(origin!==null&&origin!==u.origin||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return reject(403);
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return reject(user.status);
 const proof=await managedLifecycleActor(request,env,siteId,user.id,true);if(!proof?.host||!await managedLifecycleReadAllowed(env,siteId,proof))return reject(403);
 return servePrivatePlaybackMedia(request,env,siteId,proof,Number(raw));
 }catch{return reject(503);}
}
