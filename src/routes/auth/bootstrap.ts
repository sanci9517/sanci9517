import { error, ok } from "../../core/response";
import { generateSalt, hashPassword,bytesToBase64 } from "../../core/auth/password";
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {authSiteAllowed,sameOriginAuthMutation,readAuthJson} from '../../core/auth/auth-route-context';
import type { Env } from "../../types/env";

function tokenEqual(a:string|null,b:string|undefined):boolean{
 if(!a||!b||a.length!==b.length||a.length>2048)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
/** Legacy first-tenant setup, never a tenant onboarding/provisioning API. */
export async function authBootstrapRoute(request: Request, env: Env,siteId:string): Promise<Response> {
  if(request.method!=='POST')return error('METHOD_NOT_ALLOWED',405);
  if(siteId!==DEFAULT_SITE_ID||!await authSiteAllowed(request,env,siteId))return error('SITE_ACCESS_DENIED',403);
  if(!sameOriginAuthMutation(request)||!tokenEqual(request.headers.get('X-Admin-Bootstrap-Token'),env.ADMIN_BOOTSTRAP_TOKEN))return error('BOOTSTRAP_UNAUTHORIZED',401);
  try{if(await env.DB.prepare('SELECT id FROM users LIMIT 1').first())return error('BOOTSTRAP_ALREADY_COMPLETED',409);}
  catch{return error('BOOTSTRAP_DB_READ_FAILED',500,'Unable to read the users table');}
  const body=await readAuthJson(request,4096);
  if(!body||Object.keys(body).some(k=>!['email','displayName','password'].includes(k)))return error('INVALID_JSON',400);
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  const displayName=typeof body.displayName==='string'?body.displayName.trim():'';
  const password=typeof body.password==='string'?body.password:'';
  if(!email||!displayName||email.length>254||displayName.length>100||password.length<12||password.length>200)return error('INVALID_INPUT',400,'Invalid account data');
  let passwordHash:string,passwordSalt:string;
  try{const salt=generateSalt();passwordHash=await hashPassword(password,salt);passwordSalt=bytesToBase64(salt);}
  catch{return error('BOOTSTRAP_HASH_FAILED',500,'Unable to prepare the admin password');}
  const id=crypto.randomUUID(),now=new Date().toISOString();
  try{
    const scoped=env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled';
    // The global empty-state singleton check and active site proof are in the
    // actual write, preventing concurrent first-account creation. Bootstrap
    // with an installed membership schema also gives the first tenant an
    // explicit grant; no other sites are touched.
    const insert=env.DB.prepare(`INSERT INTO users(id,email,display_name,role,is_active,password_hash,password_salt,created_at,updated_at)
      SELECT ?,?,?,'admin',1,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM users)
      AND EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active')`)
      .bind(id,email,displayName,passwordHash,passwordSalt,now,now,siteId);
    const membership=scoped?[env.DB.prepare(`INSERT INTO site_memberships(site_id,user_id,role,status)
      SELECT ?,id,'admin','active' FROM users WHERE id=?`).bind(siteId,id)]:[];
    const audit=env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
      SELECT ?,id,'auth.bootstrap','user',id,? FROM users WHERE id=?`).bind(crypto.randomUUID(),JSON.stringify({role:'admin',siteId}),id);
    const results=await env.DB.batch([insert,...membership,audit]);
    if(results[0]?.meta.changes!==1)return error('BOOTSTRAP_ALREADY_COMPLETED',409);
    if(results.some(r=>r.meta.changes!==1))return error('BOOTSTRAP_DB_INSERT_FAILED',500);
  }catch{return error('BOOTSTRAP_DB_INSERT_FAILED',500,'Unable to create the admin account');}
  return ok({created:true,user:{id,email,displayName,role:'admin'}});
}
