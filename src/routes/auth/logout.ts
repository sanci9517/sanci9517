import { clearSessionCookie, getSessionToken } from "../../core/auth/session";
import {sessionLookupHash} from '../../core/auth/require-auth';
import {authSiteAllowed,sameOriginAuthMutation} from '../../core/auth/auth-route-context';
import { ok, error } from "../../core/response";
import type { Env } from "../../types/env";

export async function authLogoutRoute(request: Request, env: Env,siteId:string): Promise<Response> {
  if(request.method!=='POST')return error('METHOD_NOT_ALLOWED',405);
  if(!await authSiteAllowed(request,env,siteId))return error('SITE_ACCESS_DENIED',403);
  if(!sameOriginAuthMutation(request))return error('FORBIDDEN',403);
  // pagehide also fires during normal internal navigation; never destroy a
  // session for this legacy navigation beacon.
  const contentType=request.headers.get('content-type')||'';
  if(contentType.toLowerCase().startsWith('text/plain'))return ok({loggedOut:false,reason:'navigation_beacon_ignored'});
  try{
    const token=getSessionToken(request);
    const tokenHash=token?await sessionLookupHash(request,env,token,siteId):null;
    if(tokenHash){
      const session=await env.DB.prepare('SELECT id,user_id FROM sessions WHERE token_hash=? LIMIT 1').bind(tokenHash).first<{id:string;user_id:string}>();
      if(session){
        // Audit only an exact existing session. Do not delete another site's
        // valid session even if a copied raw token is presented on this host.
        await env.DB.batch([
          env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
            SELECT ?,user_id,'auth.logout','session',id,? FROM sessions WHERE id=? AND token_hash=?`)
            .bind(crypto.randomUUID(),JSON.stringify({siteId}),session.id,tokenHash),
          env.DB.prepare('DELETE FROM sessions WHERE id=? AND token_hash=?').bind(session.id,tokenHash)
        ]);
      }
    }
    const response=ok({loggedOut:true});response.headers.set('Set-Cookie',clearSessionCookie());return response;
  }catch{return error('LOGOUT_FAILED',500);}
}
