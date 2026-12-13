import { getAuthenticatedUser } from "../../core/auth/require-auth";
import { getSessionToken } from "../../core/auth/session";
import { requireSiteGrant } from '../../core/auth/site-access';
import {authSiteAllowed} from '../../core/auth/auth-route-context';
import { error, ok } from "../../core/response";
import type { Env } from "../../types/env";

export async function authSessionRoute(request: Request, env: Env,siteId:string,adminNavigation?: (role:string)=>Promise<Record<string,unknown>>): Promise<Response> {
  if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
  if(!await authSiteAllowed(request,env,siteId))return error('SITE_ACCESS_DENIED',403);
  try {
    const hasSessionCookie = getSessionToken(request) !== null;
    if (!hasSessionCookie) return ok({ authenticated: false, user: null, reason: "COOKIE_MISSING" });
    let user;
    if(env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'){
      const grant=await requireSiteGrant(request,env,siteId,'viewer');
      if(grant instanceof Response){
        if(grant.status===401)return ok({authenticated:false,user:null,reason: "SESSION_INVALID"});
        if(grant.status===403)return ok({authenticated:false,user:null,reason:'SITE_ACCESS_DENIED'});
        return grant;
      }
      user=grant.user;
    }else user=await getAuthenticatedUser(request,env,siteId);
    if(!user)return ok({authenticated:false,user:null,reason: "SESSION_INVALID"});
    const navigation=adminNavigation?await adminNavigation(user.role):undefined;
    return ok({authenticated:true,...(navigation?{navigation}:{}),user:{id:user.id,email:user.email,displayName:user.displayName,role:user.role}});
  }catch{return error('SESSION_CHECK_FAILED',500);}
}
