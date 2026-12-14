import { error, ok } from "../../core/response";
import {generateSessionToken,generateTenantSessionToken,hashSessionToken,hashTenantSessionToken,sessionCookie,SESSION_TTL_SECONDS} from "../../core/auth/session";
import { verifyPassword } from "../../core/auth/password";
import {authSiteAllowed,sameOriginAuthMutation,readAuthJson} from '../../core/auth/auth-route-context';
import {readActiveSiteRole,siteRoleAllows,type SiteRole} from '../../core/auth/site-access';
import type { Env } from "../../types/env";

type UserCredentialRow = {
  id: string;
  email: string;
  displayName: string;
  role: SiteRole;
  passwordHash: string | null;
  passwordSalt: string | null;
};

export async function authLoginRoute(request: Request, env: Env,siteId:string,expectedUserId?:string): Promise<Response> {
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  if(!await authSiteAllowed(request,env,siteId))return error('SITE_ACCESS_DENIED',403);
  if(!sameOriginAuthMutation(request))return error('FORBIDDEN',403);
  const body=await readAuthJson(request);
  if(!body||Object.keys(body).some(k=>k!=='email'&&k!=='password'))return error('INVALID_JSON',400);
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  const password=typeof body.password==='string'?body.password:'';
  if(!email||!password||email.length>320||password.length>1024)return error('INVALID_CREDENTIALS',400);

  try {
    const user = await env.DB.prepare(
      `SELECT id,email,display_name AS displayName,role,password_hash AS passwordHash,password_salt AS passwordSalt
       FROM users WHERE lower(email) = ? AND is_active = 1 LIMIT 1`
    ).bind(email).first<UserCredentialRow>();
    if (!user?.passwordHash || !user.passwordSalt || (expectedUserId!==undefined&&user.id!==expectedUserId)) return error("INVALID_CREDENTIALS", 401);
    const salt=base64ToBytes(user.passwordSalt);
    if(!await verifyPassword(password,salt,user.passwordHash))return error('INVALID_CREDENTIALS',401);
    const scoped=env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled';
    let role:SiteRole|null;
    try{role=scoped?await readActiveSiteRole(env,user.id,siteId):siteRoleAllows(user.role,'viewer')?user.role:null;}
    catch{return error('SITE_ACCESS_UNAVAILABLE',503);}
    if(role===null)return error('SITE_ACCESS_DENIED',403,'Nincs aktív hozzáférés ezen a webhelyen.');
    const token=scoped?generateTenantSessionToken():generateSessionToken();
    const tokenHash=scoped?await hashTenantSessionToken(token,siteId,request):await hashSessionToken(token);
    if(!tokenHash)return error('SITE_CONTEXT_INVALID',403);
    const sessionId=crypto.randomUUID(),expiresAt=new Date(Date.now()+SESSION_TTL_SECONDS*1000).toISOString();
    // Admission must recheck the exact user and role inside the write batch,
    // not trust a password or membership read that could have just changed.
    const insert=env.DB.prepare(`INSERT INTO sessions(id,user_id,token_hash,expires_at)
      SELECT ?,u.id,?,? FROM users u WHERE u.id=? AND u.is_active=1 AND u.password_hash=? AND u.password_salt=?
      AND ${scoped?`EXISTS(SELECT 1 FROM site_memberships m JOIN sites s ON s.id=m.site_id
        WHERE m.user_id=u.id AND m.site_id=? AND m.role=? AND m.status='active' AND s.status='active')`:'u.role=?'}`)
      .bind(sessionId,tokenHash,expiresAt,user.id,user.passwordHash,user.passwordSalt,...(scoped?[siteId,role]:[role]));
    const audit=env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
      SELECT ?,?,'auth.login','session',?,? WHERE EXISTS(SELECT 1 FROM sessions WHERE id=? AND token_hash=?)`)
      .bind(crypto.randomUUID(),user.id,sessionId,JSON.stringify({method:'password',siteId}),sessionId,tokenHash);
    const result=await env.DB.batch([insert,audit]);
    if(result[0]?.meta.changes!==1||result[1]?.meta.changes!==1)return error('SITE_ACCESS_DENIED',403);
    const response=ok({authenticated:true,user:{id:user.id,email:user.email,displayName:user.displayName,role}});
    response.headers.set('Set-Cookie',sessionCookie(token));return response;
  }catch{return error('LOGIN_FAILED',500);}
}

function base64ToBytes(value: string): Uint8Array {
  const binary=atob(value),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return bytes;
}
