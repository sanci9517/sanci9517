import {error,ok,json} from '../../core/response';
import {getAuthenticatedUser,hasRole,type AuthUser} from '../../core/auth/require-auth';
import {requireSiteGrant} from '../../core/auth/site-access';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {tenantMutationFence} from '../../core/auth/tenant-mutation-fence';
import {editorLibrarySessionFence} from '../../core/auth/editor-library-session-fence';
import {isUsageToken,readTokenUsage} from '../../core/design-token-usage';
import {componentSchemaReady} from './editor-components';
import {editorTemplateSchemaReady} from './editor-templates';
import {loadPresentation,savePresentation} from '../../core/site-presentation';
import type {Env} from '../../types/env';

export async function presentationAccess(request:Request,env:Env,siteId:string,role:'admin'|'editor'='admin'):Promise<AuthUser|Response>{
  if(!siteId?.trim())return error('SITE_CONTEXT_INVALID',403);
  if(env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'){const grant=await requireSiteGrant(request,env,siteId,role);return grant instanceof Response?grant:grant.user}
  if(siteId!==DEFAULT_SITE_ID)return error('SITE_ACCESS_DENIED',403);
  const user=await getAuthenticatedUser(request,env);if(!user)return error('UNAUTHORIZED',401);if(!hasRole(user,role))return error('FORBIDDEN',403);return user;
}
export async function adminPresentationRoute(request:Request,env:Env,siteId:string,scope?:{userId:string;fence:ReturnType<typeof tenantMutationFence>;authorize:()=>Promise<boolean>}){
  const user=scope?{id:scope.userId}:await presentationAccess(request,env,siteId);if(user instanceof Response)return user;
  try{
    if(request.method==='GET'){
      const url=new URL(request.url),params=url.searchParams;
      if(!params.size)return ok(await loadPresentation(env,siteId));
      if(request.headers.get('Sec-Fetch-Site')==='cross-site'||request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return error('INVALID_ORIGIN',403);
      if(params.size!==4||!['usage','expectedRevision','expectedOwnerId','expectedSiteId'].every(key=>params.getAll(key).length===1))return error('INVALID_TOKEN_USAGE_QUERY',400);
      const token=params.get('usage'),expected=params.get('expectedRevision')||'';
      if(!isUsageToken(token)||!/^\d{1,10}$/.test(expected)||Number(expected)>2147483647)return error('INVALID_TOKEN_USAGE_QUERY',400);
      if(params.get('expectedOwnerId')!==user.id||params.get('expectedSiteId')!==siteId)return error('SITE_ACCESS_DENIED',403);
      // The dependency graph also covers the private editor libraries. On the
      // primary route require their existing exact session+membership fence;
      // Creator already supplies its registered-owner/session SQL fence.
      const readFence=scope?{...scope.fence,denial:async()=>await scope.authorize()?null:error('FORBIDDEN',403)}:await editorLibrarySessionFence(request,env,siteId,user.id);
      if(readFence instanceof Response)return readFence;
      const recheck=async()=>{const denied=await readFence.denial();if(denied)return denied;if(!scope){const current=await presentationAccess(request,env,siteId);if(current instanceof Response)return current;if(current.id!==user.id)return error('FORBIDDEN',403);}return null;};
      const denied=await recheck();if(denied)return denied;
      let report;try{
        const initial=await loadPresentation(env,siteId);
        if(initial.revision!==Number(expected))return error('REVISION_CONFLICT',409,'A mentett stíluskészlet időközben változott.');
        if(!await componentSchemaReady(env)||!await editorTemplateSchemaReady(env))throw Error('TOKEN_USAGE_INCOMPLETE');
        report=await readTokenUsage(env,siteId,user.id,token,initial.revision,readFence);
        const latest=await loadPresentation(env,siteId);
        const finalDenied=await recheck();if(finalDenied)return finalDenied;
        if(latest.revision!==initial.revision||JSON.stringify(latest.draft.tokens)!==JSON.stringify(initial.draft.tokens)||JSON.stringify(latest.published)!==JSON.stringify(initial.published))return error('REVISION_CONFLICT',409,'A mentett stíluskészlet időközben változott.');
      }catch{const denied=await recheck();if(denied)return denied;return error('TOKEN_USAGE_INCOMPLETE',503,'A mentett függőségek nem ellenőrizhetők teljes körűen. Nincs részleges találati lista.');}
      return json({ok:true,data:report},200,{'Cache-Control':'private, no-store','Vary':'Cookie','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'});
    }
    if(request.method!=='PUT'||new URL(request.url).searchParams.has('usage'))return error('METHOD_NOT_ALLOWED',405);
    let body;try{body=await request.json() as any}catch{return error('INVALID_JSON',400)}
    if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>16000)return error('INVALID_PRESENTATION',400);
    if(Object.keys(body).some(key=>!['expectedRevision','tokens','publish','restorePublished','restoreRevision'].includes(key)))return error('INVALID_PRESENTATION',400);
    if(body.publish!==undefined&&typeof body.publish!=='boolean')return error('INVALID_PRESENTATION',400);
    if(body.restorePublished!==undefined&&typeof body.restorePublished!=='boolean')return error('INVALID_PRESENTATION',400);
    if(body.restoreRevision!==undefined&&(!Number.isInteger(body.restoreRevision)||body.restoreRevision<0))return error('INVALID_PRESENTATION',400);
    if(body.publish===true&&(body.restorePublished===true||body.restoreRevision!==undefined))return error('INVALID_PRESENTATION',400,'A visszaállítás csak piszkozat lehet.');
    const writeFence=scope?.fence??tenantMutationFence(siteId,user.id,'admin',env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled');
    const result=await savePresentation(env,siteId,user.id,body,writeFence);
    if(result)return ok(result);
    const current=scope?(await scope.authorize()?user:error('FORBIDDEN',403)):await presentationAccess(request,env,siteId,'admin');
    if(current instanceof Response)return current;
    return error('REVISION_CONFLICT',409,'A stíluskészlet időközben változott. A helyi munka megmaradt; töltsd be és hasonlítsd össze a friss verziót.');
  }catch(cause){const message=cause instanceof Error?cause.message:String(cause);if(message==='SITE_PRESENTATION_UNAVAILABLE'||message==='SITE_PRESENTATION_INVALID'||/SQLITE|D1_|database|no such table/i.test(message))return error('SITE_PRESENTATION_UNAVAILABLE',503);if(message==='EXPECTED_REVISION_REQUIRED')return error(message,428);return error('INVALID_PRESENTATION',400,message)}
}
