import type {Env} from '../../types/env';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {resolvedRequestSite} from '../../core/site-domain';
import {getSessionToken,hashTenantSessionToken} from '../../core/auth/session';
import {getAuthenticatedUser} from '../../core/auth/require-auth';
import {bytesToBase64} from '../../core/auth/password';
import {error} from '../../core/response';

type Counts={activeSites:number;automatic:number};
// The deployment names one principal. A local admin, a provider operator
// or a creator handle alone never confers platform authority.
export async function ownerSummary(request:Request,env:Env,siteId:string,userId:string):Promise<Counts|null>{
 try{
  const url=new URL(request.url);
  if(!env.PLATFORM_OWNER_BINDING||env.SITE_MEMBERSHIP_ENFORCEMENT!=='enabled'||
     siteId!==DEFAULT_SITE_ID||resolvedRequestSite(request,env)?.siteId!==siteId||
     url.protocol!=='https:'||url.origin!==env.PLATFORM_OWNER_ORIGIN||request.method!=='GET')return null;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('platform-owner/v1:'+userId));
  if(bytesToBase64(new Uint8Array(digest))!==env.PLATFORM_OWNER_BINDING)return null;
  const token=getSessionToken(request);
  const hash=token&&await hashTenantSessionToken(token,siteId,request);
  if(!hash)return null;
  return await env.DB.prepare(`SELECT
    (SELECT count(*) FROM sites WHERE status='active') activeSites,
    (SELECT count(*) FROM sites WHERE id GLOB 'creator_*') automatic
    FROM sessions se JOIN users u ON u.id=se.user_id
    JOIN site_memberships m ON m.user_id=u.id JOIN sites s ON s.id=m.site_id
    WHERE se.token_hash=? AND se.expires_at>? AND u.id=? AND u.is_active=1
    AND s.id=? AND s.status='active' AND m.role='admin' AND m.status='active' LIMIT 1`)
    .bind(hash,new Date().toISOString(),userId,siteId).first<Counts>();
 }catch{return null}
}

export async function platformPage(request:Request,env:Env,siteId:string){
 const url=new URL(request.url);
 if(request.method!=='GET'||url.search||siteId!==DEFAULT_SITE_ID)return error('ACCESS_DENIED',403);
 const user=await getAuthenticatedUser(request,env,siteId);
 if(!user)return Response.redirect(new URL('/admin/login',request.url).href,302);
 const stats=await ownerSummary(request,env,siteId,user.id);
 if(!stats)return error('ACCESS_DENIED',403);
 const limit=Number(env.CREATOR_SIGNUP_LIMIT);
 const configured=env.CREATOR_SIGNUP_ORIGIN===url.origin&&env.CREATOR_TURNSTILE_SECRET&&
  /^[a-zA-Z0-9_-]+$/.test(env.CREATOR_TURNSTILE_KEY||'')&&env.SITE_SCOPED_SETTINGS_ENABLED==='enabled'&&
  Number.isSafeInteger(limit)&&limit>0;
 const status=!configured?'Kikapcsolva':stats.automatic>=limit?'A keret betelt':'Engedélyezve';
 return new Response(`<!doctype html><html lang="hu"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>Youfreely · Platform áttekintése</title><style>
 body{margin:0;background:#101627;color:#eef3ff;font:1rem/1.5 system-ui}
 main{max-width:48rem;margin:6vh auto;padding:1.25rem}
 a,small{color:#87efcf}h1{font-size:clamp(1.6rem,5vw,2.4rem)}
 dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:1rem}
 dl div,section{background:#192741;padding:1.2rem;border:1px solid #415173;border-radius:1rem}
 p,dt{color:#c3cee9}dd{margin:0;font-size:2rem;font-weight:bold}h2{font-size:1.15rem;margin:0}
 </style><main><a href="/admin">← Saját Creator-fiókom</a>
 <h1>Platform áttekintése</h1><small>Tulajdonosi nézet · csak olvasás</small>
 <dl><div><dt>Aktív webhelyek</dt><dd>${stats.activeSites}</dd></div>
 <div><dt>Önkiszolgáló regisztrációval létrehozott munkaterek</dt><dd>${stats.automatic}</dd></div></dl>
 <section><h2>Új regisztrációk</h2><p>${status}</p>
 ${configured?'<p>Szabad helyek száma: '+Math.max(0,limit-stats.automatic)+'</p>':''}
 </section><p>A saját webhelyed beleszámít az aktív webhelyekbe. Ez a nézet nem ad hozzáférést más alkotók tartalmaihoz.</p></main></html>`,
 {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',
 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
