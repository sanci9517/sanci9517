import {error} from '../response';
import {DEFAULT_SITE_ID,isSiteId} from '../site-context';
import {requestHostSiteBinding,resolvedRequestSite} from '../site-domain';
import type {Env} from '../../types/env';
import {getAuthenticatedUser,hasRole,sessionLookupHash,type AuthUser} from './require-auth';
import {requireSiteGrant} from './site-access';
import {getSessionToken} from './session';
import {tenantMutationFence} from './tenant-mutation-fence';

export type PageLifecycleFence={sql:string;args:string[]};
export type PageLifecycleAccess={user:AuthUser;fence:PageLifecycleFence;denial:()=>Promise<Response|null>};
/** The caller's site must be the verified request host, not a document/header
 * identifier. The SQL fence is shared by the draft/read/write lifecycle and
 * rechecks the SAME session, account, active site and local role at effect time.
 * First-site legacy role remains deliberate; it is never a host/site bypass. */
export async function pageLifecycleAccess(request:Request,env:Env,siteId:string):Promise<PageLifecycleAccess|Response>{
 if(!isSiteId(siteId))return error('SITE_CONTEXT_INVALID',403);
 const binding=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
 if(!binding||binding.siteId!==siteId||resolved&&resolved.siteId!==siteId)return error('SITE_ACCESS_DENIED',403);
 const membershipEnforced=env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled';
 let user:AuthUser;
 if(membershipEnforced){const grant=await requireSiteGrant(request,env,siteId,'editor');if(grant instanceof Response)return grant;user=grant.user;}
 else {if(siteId!==DEFAULT_SITE_ID)return error('SITE_ACCESS_DENIED',403);const actor=await getAuthenticatedUser(request,env);if(!actor)return error('UNAUTHORIZED',401);if(!hasRole(actor,'editor'))return error('FORBIDDEN',403);user=actor;}
 const token=getSessionToken(request),tokenHash=token?await sessionLookupHash(request,env,token,membershipEnforced?siteId:undefined):null;
 if(!tokenHash)return error('UNAUTHORIZED',401);
 const membership=tenantMutationFence(siteId,user.id,'editor',membershipEnforced);
 const fence:PageLifecycleFence={sql:`(${membership.sql}) AND EXISTS (SELECT 1 FROM sessions auth_session JOIN users auth_user ON auth_user.id=auth_session.user_id WHERE auth_session.token_hash=? AND auth_session.user_id=? AND julianday(auth_session.expires_at)>julianday('now') AND auth_user.is_active=1${membershipEnforced?'':" AND auth_user.role IN ('admin','editor')"}) AND EXISTS (SELECT 1 FROM sites auth_site WHERE auth_site.id=? AND auth_site.status='active')${binding.requiresVerifiedDomain?" AND EXISTS (SELECT 1 FROM site_domains auth_domain WHERE auth_domain.hostname=? AND auth_domain.site_id=? AND auth_domain.status='verified' AND auth_domain.verified_at IS NOT NULL)":''}`,
 args:[...membership.args,tokenHash,user.id,siteId,...(binding.requiresVerifiedDomain?[binding.hostname,siteId]:[])]};
 const denial=async():Promise<Response|null>=>{
  const allowed=await env.DB.prepare(`SELECT 1 AS authorized WHERE ${fence.sql}`).bind(...fence.args).first<{authorized:number}>();
  if(allowed?.authorized===1)return null;
  // The secondary auth reads only classify denial; never upgrade it to success.
  if(membershipEnforced){const grant=await requireSiteGrant(request,env,siteId,'editor');return grant instanceof Response?grant:grant.user.id!==user.id?error('EDITOR_ACCOUNT_CHANGED',409):error('SITE_ACCESS_DENIED',403);}
  const actor=await getAuthenticatedUser(request,env);return !actor?error('UNAUTHORIZED',401):actor.id!==user.id?error('EDITOR_ACCOUNT_CHANGED',409):!hasRole(actor,'editor')?error('FORBIDDEN',403):error('SITE_ACCESS_DENIED',403);
 };
 const denied=await denial();return denied??{user,fence,denial};
}
