import type {Env} from '../../types/env';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {readAuthJson,sameOriginAuthMutation} from '../../core/auth/auth-route-context';
import {getSessionToken,hashTenantSessionToken,hashSessionToken,clearSessionCookie} from '../../core/auth/session';
import {bytesToBase64,generateSalt,hashPassword,verifyPassword} from '../../core/auth/password';
import {error,ok} from '../../core/response';

type Scope={site:string;digest:string;slug?:string};
const denied=()=>error('ACCESS_DENIED',403);

export function primarySecurityReady(url:URL,env:Env,site:string){
 return site===DEFAULT_SITE_ID&&url.origin===env.CREATOR_SIGNUP_ORIGIN&&url.protocol==='https:'&&
   env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'&&env.SITE_SCOPED_SETTINGS_ENABLED==='enabled';
}

export async function primarySecurity(request:Request,env:Env,site:string){
 if(!primarySecurityReady(new URL(request.url),env,site))return denied();
 const token=getSessionToken(request);
 const digest=token&&await hashTenantSessionToken(token,site,request);
 if(!digest)return denied();
 return accountSecurity(request,env,{site,digest});
}

// Use the current session, not a user id sent by the form. Recheck that
// exact session, membership and password version inside the write batch.
export async function accountSecurity(request:Request,env:Env,{site,digest,slug}:Scope){
 const url=new URL(request.url);
 if(url.search||!['GET','POST'].includes(request.method))return denied();
 if(request.method==='POST'&&(request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request)))return denied();
 const actor=`FROM users u JOIN sessions se ON se.user_id=u.id
   JOIN site_memberships m ON m.user_id=u.id JOIN sites s ON s.id=m.site_id
   WHERE u.is_active=1 AND se.token_hash=? AND julianday(se.expires_at)>julianday('now')
   AND s.id=? AND s.status='active' AND m.status='active' AND m.role IN ('viewer','editor','admin')
   ${slug?`AND s.slug=? AND m.role='admin' AND s.id GLOB 'creator_*'
     AND EXISTS(SELECT 1 FROM audit_log a WHERE a.entity_id=s.id AND a.user_id=u.id AND a.action='creator.register')`:''}`;
 const args=[digest,site,...(slug?[slug]:[])];
 const db=env.DB;
 try{
  const row=await db.prepare(`SELECT u.id,u.email,u.password_hash hash,u.password_salt salt,
    (SELECT count(*) FROM sessions other WHERE other.user_id=u.id AND other.token_hash<>se.token_hash
      AND julianday(other.expires_at)>julianday('now')) others ${actor}`)
   .bind(...args).first<{id:string;email:string;hash:string;salt:string;others:number}>();
  if(!row?.hash||!row.salt)return denied();
  const binding=await hashSessionToken(JSON.stringify(['account-security/v1',site,row.id,digest]));
  if(request.method==='GET')return securityPage(binding,row.others,slug);
  const body=await readAuthJson(request,8192);
  if(!body||body.binding!==binding||(body.action!=='change'&&body.action!=='others')||
    Object.keys(body).some(k=>!['action','binding','current','next'].includes(k)))return denied();
  const change=body.action==='change';
  if(!change&&body.next!==undefined)return denied();
  const current=body.current,next=body.next;
  if(typeof current!=='string'||!current||current.length>1024)return denied();
  if(!await verifyPassword(current,Uint8Array.from(atob(row.salt),c=>c.charCodeAt(0)),row.hash))return denied();
  const auditId=crypto.randomUUID();
  const statements=[db.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
    SELECT ?,u.id,?,'user',u.id,? ${actor} AND u.id=? AND u.password_hash=? AND u.password_salt=? AND u.email=?`)
   .bind(auditId,change?'auth.password.changed':'auth.sessions.others_revoked',JSON.stringify({siteId:site}),...args,row.id,row.hash,row.salt,row.email)];
  const admitted='EXISTS(SELECT 1 FROM audit_log WHERE id=? AND user_id=?)';
  if(change){
   const email=row.email.toLowerCase();
   if(typeof next!=='string'||next.trim().length<12||next.length>200||next===current||
      [email,email.split('@')[0],slug||'sanci9517'].includes(next.trim().toLowerCase()))return error('NEW_PASSWORD_INVALID',400);
   const salt=generateSalt(),hash=await hashPassword(next,salt);
   statements.push(db.prepare(`UPDATE users SET password_hash=?,password_salt=?,updated_at=CURRENT_TIMESTAMP
     WHERE id=? AND ${admitted}`).bind(hash,bytesToBase64(salt),row.id,auditId,row.id));
  }
  // Credentials are personal across memberships. Only this account's
  // sessions are revoked. The current one also ends on password change.
  statements.push(db.prepare(`DELETE FROM sessions WHERE user_id=? AND ${admitted} AND (?=1 OR token_hash<>?)`)
   .bind(row.id,auditId,row.id,change?1:0,digest));
  const result=await db.batch(statements);
  if(result[0].meta.changes!==1)return denied();
  const response=ok({loggedOut:change});
  if(change)response.headers.set('Set-Cookie',slug?'__Host-creator=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0':clearSessionCookie());
  return response;
 }catch{return error('SECURITY_UNAVAILABLE',503)}
}

function securityPage(binding:string,others:number,slug?:string){
 const nonce=crypto.randomUUID();
 return new Response(`<!doctype html><html lang="hu"><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1"><title>Fiókbiztonság · Youfreely</title>
 <style nonce="${nonce}">
 *{box-sizing:border-box}body{margin:0;background:#101627;color:#eff4ff;font:1rem/1.5 system-ui}
 main{max-width:31rem;margin:3vh auto;padding:1.25rem}a,strong,[role=status]{color:#87efcf}
 h1{font-size:1.8rem}p,small{color:#c3cee9}label{display:block;margin-top:1rem}
 input,button{display:block;width:100%;font:inherit;border:1px solid #61799b;border-radius:.65rem;background:#192741;color:inherit;padding:.75rem;margin:.4rem 0}
 button{cursor:pointer;margin-top:1rem;font-weight:650}button[type=submit]{background:#87efcf;color:#10243b}
 button:disabled{opacity:.55}section{margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid #61799b}
 </style><main><a href="${slug?'/creator/'+slug:'/admin'}">← Vissza a munkatérbe</a>
 <h1>Fiókbiztonság</h1>
 <form method="post" autocomplete="off">
 <label>Jelenlegi jelszó<input name="current" type="password" autocomplete="current-password" maxlength="1024" required></label>
 <small>Mindkét művelethez szükséges.</small>
 <section><strong>Más aktív munkamenetek száma · ${others}</strong>
 <p>A többi böngészőből és eszközről kijelentkezhetsz. Itt bejelentkezve maradsz.</p>
 <button type="button" id="others" ${others?'':'disabled'}>Többi munkamenet lezárása</button></section>
 <section><strong>Jelszó módosítása</strong>
 <label>Új jelszó<input name="next" type="password" autocomplete="new-password" minlength="12" maxlength="200" required></label>
 <small>Legalább 12 karakter. Térjen el a korábbi jelszótól, az e-mail-címtől és a felhasználónévtől.</small>
 <label>Új jelszó megerősítése<input name="repeat" type="password" autocomplete="new-password" maxlength="200" required></label>
 <p>A módosítás minden munkamenetedet lezárja, ezt is. Előtte mentsd a szerkesztett oldalakat.</p>
 <button type="submit">Jelszócsere és kijelentkezés</button></section></form>
 <p role="status" tabindex="-1"></p></main>
 <script nonce="${nonce}">
 const form=document.querySelector('form'),statusLine=document.querySelector('[role=status]'),others=document.querySelector('#others');
 const submit=form.querySelector('button[type=submit]');
 let hasOthers=!others.disabled;
 function notify(text){statusLine.textContent=text;statusLine.focus()}
 async function save(change){
  if(submit.disabled||!form.elements.current.reportValidity())return;
  if(change&&form.elements.next.value!==form.elements.repeat.value){notify('Az új jelszavak nem egyeznek.');return}
  submit.disabled=others.disabled=true;
  const body={binding:'${binding}',action:change?'change':'others',current:form.elements.current.value};
  if(change)body.next=form.elements.next.value;
  try{
   const r=await fetch(location.pathname,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   if(r.ok){
    form.reset();
    if(change){location.replace('/admin/login#password-changed');return}
    hasOthers=false;document.querySelector('strong').textContent='Más aktív munkamenetek száma · 0';
    notify('A többi munkamenetedet lezártuk.');submit.disabled=false;return;
   }
   notify(r.status===400?'Válassz másik új jelszót.':r.status===403?'Ellenőrizd a jelenlegi jelszavadat és a bejelentkezést.':'A művelet nem sikerült. Próbáld újra később.');
  }catch{notify('A művelet eredménye bizonytalan. Ellenőrizd a bejelentkezésedet.')}
  submit.disabled=false;others.disabled=!hasOthers;
 }
 form.onsubmit=e=>{e.preventDefault();save(true)};
 others.onclick=()=>save(false);
 </script></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
  'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`}});
}
