import type {Env} from '../../types/env';
import {error,ok} from '../../core/response';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {authSiteAllowed,readAuthJson,sameOriginAuthMutation} from '../../core/auth/auth-route-context';
import {bytesToBase64,generateSalt,hashPassword} from '../../core/auth/password';

const denied=()=>error('INVITATION_UNAVAILABLE',403);
export async function creatorInviteRoute(request:Request,env:Env,siteId:string):Promise<Response>{
 const url=new URL(request.url);
 const parts=env.CREATOR_INVITE?.split(':')??[];
 const [site,host,until,digest]=parts;
 const expiry=Number(until),now=Math.floor(Date.now()/1000);
 if(parts.length!==4||site!==siteId||site===DEFAULT_SITE_ID||url.origin!=='https://'+host||url.search||
    !Number.isSafeInteger(expiry)||expiry<=now||expiry>now+86400||!/^[a-f0-9]{64}$/.test(digest)||
    env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled'||!await authSiteAllowed(request,env,siteId))return denied();
 if(request.method==='GET'&&url.pathname==='/admin/creator-invite')return invitePage();
 if(request.method!=='POST'||url.pathname!=='/api/auth/creator-invite'||request.headers.get('Origin')!==url.origin||
    !sameOriginAuthMutation(request))return denied();
 const data=await readAuthJson(request,4096);
 if(!data||Object.keys(data).some(k=>!['email','code','displayName','password','confirm'].includes(k)))return denied();
 const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
 const name=typeof data.displayName==='string'?data.displayName.trim():'';
 const {password,code}=data;
 if(data.confirm!=='yes'||typeof code!=='string'||!/^[\w-]{43}$/.test(code)||!name||name.length>100||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||
    typeof password!=='string'||password.length<12||password.length>200)return denied();
 const bytes=new TextEncoder().encode(JSON.stringify([site,host,email,expiry,code]));
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 let diff=0;
 for(let i=0;i<64;i++)diff|=actual.charCodeAt(i)^digest.charCodeAt(i);
 if(diff)return denied();
 // The D1 batch serializes first membership creation. A retained audit row
 // prevents reusing the invitation even after deleting the account.
 try{
  const id=crypto.randomUUID(),auditId='creator-invite:'+digest;
  const salt=generateSalt(),hash=await hashPassword(password,salt);
  const insert=env.DB.prepare(`INSERT INTO users(id,email,display_name,role,is_active,password_hash,password_salt,created_at,updated_at)
    SELECT ?,?,?,'viewer',1,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
    FROM sites s JOIN site_domains d ON d.site_id=s.id
    WHERE s.id=? AND s.status='active' AND d.hostname=? AND d.status='verified' AND d.verified_at IS NOT NULL
    AND unixepoch()<? AND NOT EXISTS(SELECT 1 FROM site_memberships WHERE site_id=s.id)
    AND NOT EXISTS(SELECT 1 FROM users WHERE lower(email)=?)
    AND NOT EXISTS(SELECT 1 FROM audit_log WHERE id=?)`)
    .bind(id,email,name,hash,bytesToBase64(salt),site,host,expiry,email,auditId);
  const grant=env.DB.prepare(`INSERT INTO site_memberships(site_id,user_id,role,status)
    SELECT ?,id,'admin','active' FROM users WHERE id=?`).bind(site,id);
  const audit=env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
    SELECT ?,id,'creator.invite.accepted','site',?,'{}' FROM users WHERE id=?`).bind(auditId,site,id);
  const results=await env.DB.batch([insert,grant,audit]);
  return results.every(r=>r.meta.changes===1)?ok({created:true}):denied();
 }catch{return error('INVITATION_UNAVAILABLE',503)}
}

function invitePage(){
 const nonce=crypto.randomUUID();
 return new Response(`<!doctype html><html lang="hu"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Creator-meghívás</title>
<style nonce="${nonce}">
body{background:#101627;color:#f5f8ff;font:1rem/1.5 system-ui;margin:0}
main{max-width:26rem;margin:4vh auto;padding:1.5rem}
h1{font-size:1.8rem}p{color:#c3cee9}label{display:block;margin:1rem 0}
input:not([type=checkbox]),button{display:block;width:100%;padding:.75rem;box-sizing:border-box;font:inherit;border:1px solid #7283a5;border-radius:.6rem;background:#1a233b;color:inherit}
button{color:#091929;background:#82ebce;font-weight:bold;cursor:pointer}button:disabled{opacity:.6}
a{color:#82ebce}strong{overflow-wrap:anywhere}
</style><main><h1>Creator-fiók létrehozása</h1>
<p>Az új fiókkal ezt a webhelyet kezelheted<br><strong id="host"></strong></p>
<form method="post" action="/api/auth/creator-invite">
<label>Meghívókód<input name="code" required autocomplete="one-time-code" maxlength="43" minlength="43"></label>
<label>Meghívott e-mail-cím<input name="email" type="email" required autocomplete="username" maxlength="254"></label>
<label>Megjelenő név<input name="displayName" required maxlength="100"></label>
<label>Új jelszó (legalább 12 karakter)<input name="password" type="password" required autocomplete="new-password" minlength="12" maxlength="200"></label>
<label><input name="confirm" type="checkbox" value="yes" required> Elfogadom a webhely adminisztrátori meghívását.</label>
<button>Fiók létrehozása</button></form>
<p role="status" aria-live="polite"></p><a href="/admin/login">Bejelentkezés</a></main>
<script nonce="${nonce}">
document.querySelector('#host').textContent=location.hostname;
const form=document.querySelector('form'),button=form.querySelector('button'),message=document.querySelector('[role=status]');
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(button.disabled)return;
 button.disabled=true;
 message.textContent='Meghívás ellenőrzése…';
 try{
  const response=await fetch(form.action,{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
  if(response.status===403){message.textContent='A meghívás nem használható. Ellenőrizd a kódot és az e-mail-címet, vagy kérj új meghívót.';button.disabled=false;return}
  if(!response.ok||!(await response.json()).data?.created)throw Error();
  form.reset();form.hidden=true;message.textContent='Elkészült a fiókod. Most már bejelentkezhetsz.';
 }catch{message.textContent='Az eredmény bizonytalan. Először próbálj bejelentkezni.'}
});
</script></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
 'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
 'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
}
