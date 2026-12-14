import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {hashPassword,generateSalt,bytesToBase64} from '../src/core/auth/password.ts';
import {hashSessionToken,getSessionToken,hashTenantSessionToken,generateTenantSessionToken} from '../src/core/auth/session.ts';
import {resolveRequestSite} from '../src/core/site-domain.ts';
import {requireSiteGrant} from '../src/core/auth/site-access.ts';
import {enforceAdminTenantGate,requiredSiteRole} from '../src/core/auth/admin-tenant-gate.ts';
import {authLoginRoute} from '../src/routes/auth/login.ts';
import {authSessionRoute} from '../src/routes/auth/session.ts';
import {authLogoutRoute} from '../src/routes/auth/logout.ts';
import {authBootstrapRoute} from '../src/routes/auth/bootstrap.ts';
const A='site-default',B='site-secondary',O1='https://first.test',O2='https://second.test',ALIAS='https://second-alias.test',BOOT='https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev';
const password='example-test-password-2026';
const membership=readFileSync(new URL('../scripts/pending/0026_site_memberships.sql',import.meta.url),'utf8');
async function fixture(t,{seed=true,installed=true}={}){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE,display_name TEXT,role TEXT,is_active INTEGER,password_hash TEXT,password_salt TEXT,created_at TEXT,updated_at TEXT);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),token_hash TEXT UNIQUE,expires_at TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT REFERENCES sites(id),status TEXT,verified_at TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 INSERT INTO sites VALUES('${A}','First','active'),('${B}','Second','active');
 INSERT INTO site_domains VALUES('first.test','${A}','verified','2026-12-01'),('second.test','${B}','verified','2026-12-01'),('second-alias.test','${B}','verified','2026-12-01');`);
 if(installed)db.exec(membership);
 if(seed){
  const salt=generateSalt(),hash=await hashPassword(password,salt);
  for(const [id,role] of [['shared','admin'],['secondary','viewer'],['revoked','admin']])db.prepare('INSERT INTO users VALUES(?,?,?,?,1,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)').run(id,id+'@test.invalid',id,role,hash,bytesToBase64(salt));
  if(installed)db.exec(`INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('${A}','shared','admin','active'),('${B}','shared','viewer','active'),('${B}','secondary','admin','active'),('${B}','revoked','admin','revoked');`);
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run('legacy-id','shared',await hashSessionToken('legacy-cookie'),'2999-01-01T00:00:00.000Z');
 }
 const calls=[];
 const DB={beforeBatch:null,prepare(sql){const stmt=db.prepare(sql);let args=[];return {bind(...v){args=v;return this;},async first(){calls.push(sql);return stmt.get(...args)??null;},run(){calls.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}};},async batch(statements){
  if(this.beforeBatch){const hook=this.beforeBatch;this.beforeBatch=null;hook();}
  db.exec('BEGIN');try{const results=statements.map(v=>v.run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}
 }};
 const env={DB,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'first.test':A,'second.test':B,'second-alias.test':B}),ADMIN_BOOTSTRAP_TOKEN:'bootstrap-fixture-secret'};
 const request=(origin,path,method='GET',token=null,body,extra={})=>new Request(origin+path,{method,headers:{...(token?{Cookie:`sanci9517_session=${token}`}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...(method==='POST'?{Origin:origin}:{}),...extra},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
 const login=(origin,site,user='shared',extra={},pw=password)=>authLoginRoute(request(origin,'/api/auth/login','POST',null,{email:user+'@test.invalid',password:pw},extra),env,site);
 const session=(origin,site,token,extra={})=>authSessionRoute(request(origin,'/api/auth/session','GET',token,undefined,extra),env,site);
 const logout=(origin,site,token,extra={})=>authLogoutRoute(request(origin,'/api/auth/logout','POST',token,undefined,extra),env,site);
 const bootstrap=(origin,site,email)=>authBootstrapRoute(request(origin,'/api/auth/bootstrap','POST',null,{email,displayName:'Owner',password},{'X-Admin-Bootstrap-Token':env.ADMIN_BOOTSTRAP_TOKEN}),env,site);
 return {db,env,request,login,session,logout,bootstrap,calls};
}
function bearer(r){const cookie=r.headers.get('set-cookie');assert.ok(cookie);for(const flag of ['Path=/','HttpOnly','Secure','SameSite=Lax'])assert.ok(cookie.includes(flag));assert.doesNotMatch(cookie,/Domain=/);const token=cookie.split(';')[0].split('=')[1];assert.match(token,/^v2\.[A-Za-z0-9_-]{43}$/);return token;}
const result=async r=>(await r.json()).data;
const count=(f,table)=>f.db.prepare(`SELECT count(*) n FROM ${table}`).get().n;
test('real password login returns exact membership role; tokens cross neither tenant nor origin including aliases',async t=>{
 const f=await fixture(t);const first=await f.login(O1,A),second=await f.login(O2,B);
 assert.equal(first.status,200);assert.equal(second.status,200);const token1=bearer(first),token2=bearer(second);assert.notEqual(token1,token2);
 assert.equal((await result(first)).user.role,'admin');assert.equal((await result(second)).user.role,'viewer');
 assert.equal((await result(await f.session(O1,A,token1))).user.role,'admin');assert.equal((await result(await f.session(O2,B,token2))).user.role,'viewer');
 for(const [origin,site,token] of [[O2,B,token1],[O1,A,token2],[ALIAS,B,token2]]){
  const check=await result(await f.session(origin,site,token));assert.equal(check.authenticated,false);assert.equal(check.reason,'SESSION_INVALID');
  const denied=await requireSiteGrant(f.request(origin,'/api/admin/settings','GET',token),f.env,site,'viewer');assert.ok(denied instanceof Response);assert.equal(denied.status,401);
 }
 const scoped=await requireSiteGrant(f.request(O2,'/api/admin/settings','GET',token2),f.env,B,'viewer');assert.equal(scoped.role,'viewer');assert.equal(scoped.user.role,'viewer');
 assert.equal((await requireSiteGrant(f.request(O2,'/api/admin/settings','GET',token2),f.env,B,'admin')).status,403);
 assert.equal((await f.login(O1,A,'secondary')).status,403,'secondary admin does not inherit first-site membership');
 const newAdmin=await f.login(O2,B,'secondary');assert.equal(newAdmin.status,200);assert.equal((await result(newAdmin)).user.role,'admin','global viewer with secondary admin grant');
 assert.doesNotMatch(JSON.stringify(f.db.prepare('SELECT * FROM sessions').all()),new RegExp(token1.replace('.','\\.')+'|'+token2.replace('.','\\.')));
});
test('site-role and revocation are checked afresh on session and protected routes; no legacy portable token in strict mode',async t=>{
 const f=await fixture(t),first=bearer(await f.login(O1,A)),second=bearer(await f.login(O2,B,'secondary'));
 assert.equal((await result(await f.session(O1,A,'legacy-cookie'))).authenticated,true,'legacy default-site user remains compatible');
 assert.equal((await result(await f.session(O2,B,'legacy-cookie'))).authenticated,false,'legacy default cookie cannot enter actual secondary routes');
 f.db.prepare('UPDATE site_memberships SET role=? WHERE site_id=? AND user_id=?').run('viewer',B,'secondary');
 assert.equal((await result(await f.session(O2,B,second))).user.role,'viewer');
 assert.equal((await requireSiteGrant(f.request(O2,'/api/admin/settings','GET',second),f.env,B,'admin')).status,403);
 f.db.prepare('UPDATE site_memberships SET status=? WHERE site_id=? AND user_id=?').run('revoked',B,'secondary');
 assert.deepEqual(await result(await f.session(O2,B,second)),{authenticated:false,user:null,reason:'SITE_ACCESS_DENIED'});
 assert.equal((await requireSiteGrant(f.request(O2,'/api/admin/settings','GET',second),f.env,B,'viewer')).status,403);
 assert.equal((await result(await f.session(O1,A,first))).authenticated,true,'revocation affects only target tenant');
 f.env.SITE_TENANT_ADMIN_ENABLED='disabled';assert.equal((await f.login(O2,B)).status,403);assert.equal((await f.session(O2,B,second)).status,403);
 f.env.SITE_TENANT_ADMIN_ENABLED='enabled';delete f.env.SITE_MEMBERSHIP_ENFORCEMENT;assert.equal((await f.login(O2,B)).status,403);
 assert.equal((await f.login(O1,A)).status,200,'legacy compatibility remains canonical-only');
});
test('verified host binding is authoritative; headers and forged target site never route or transfer a session',async t=>{
 const f=await fixture(t);const token=bearer(await f.login(O2,B,'secondary'));
 assert.equal(await resolveRequestSite(f.request('https://unmapped.test','/admin','GET',null,undefined,{'X-Site-ID':A,Host:'first.test','X-Forwarded-Host':'first.test'}),f.env),null);
 assert.equal((await f.login('https://unmapped.test',A)).status,403);assert.equal((await f.login(O2,A)).status,403);
 const resolved=await resolveRequestSite(f.request(O2,'/admin','GET',null,undefined,{'X-Site-ID':A,'X-Forwarded-Host':'first.test'}),f.env);assert.equal(resolved.siteId,B);
 f.db.prepare('UPDATE site_domains SET status=? WHERE hostname=?').run('pending','second.test');assert.equal((await f.session(O2,B,token)).status,403);
 f.db.prepare('UPDATE site_domains SET status=?,site_id=? WHERE hostname=?').run('verified',A,'second.test');
 f.env.SITE_HOST_BINDINGS=JSON.stringify({'first.test':A,'second.test':A});
 assert.equal((await result(await f.session(O2,A,token))).authenticated,false,'rebound domain cannot transfer earlier session');
 f.env.SITE_HOST_BINDINGS='{malformed';assert.equal(await resolveRequestSite(f.request(BOOT,'/'),f.env),null,'bad deployment binding cannot silently fall back');
 f.env.SITE_HOST_BINDINGS=JSON.stringify({[new URL(BOOT).hostname]:B});assert.equal(await resolveRequestSite(f.request(BOOT,'/'),f.env),null,'explicit conflicting alias fails closed');
 f.env.SITE_HOST_BINDINGS='{}';assert.equal((await resolveRequestSite(f.request(BOOT,'/'),f.env)).siteId,A,'sole explicit legacy workers.dev alias remains');
});
test('no login or audit row on missing/revoked membership, bad password or concurrent authorization change',async t=>{
 const f=await fixture(t);const sessions=count(f,'sessions'),audits=count(f,'audit_log');
 assert.equal((await f.login(O2,B,'revoked')).status,403);assert.equal((await f.login(O1,A,'secondary')).status,403);assert.equal((await f.login(O2,B,'shared',{},'wrong')).status,401);
 assert.equal(count(f,'sessions'),sessions);assert.equal(count(f,'audit_log'),audits);
 f.env.DB.beforeBatch=()=>f.db.prepare('UPDATE site_memberships SET status=? WHERE site_id=? AND user_id=?').run('revoked',B,'shared');
 const raced=await f.login(O2,B);assert.equal(raced.status,403);assert.equal(raced.headers.get('set-cookie'),null);
 assert.equal(count(f,'sessions'),sessions);assert.equal(count(f,'audit_log'),audits);
 f.db.exec('DROP TABLE site_memberships');assert.equal((await f.login(O1,A)).status,503,'missing installed schema never falls back to global role');
});
test('cross-origin auth and ambiguous cookies are rejected; logout only alters the exact site-origin session',async t=>{
 const f=await fixture(t),one=bearer(await f.login(O1,A)),two=bearer(await f.login(O2,B));
 const before=count(f,'sessions');
 for(const extra of [{Origin:O2},{'Sec-Fetch-Site':'same-site'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await f.login(O1,A,'shared',extra)).status,403);
 assert.equal((await f.logout(O1,A,one,{Origin:O2})).status,403);
 assert.equal((await f.logout(O2,B,one)).status,200);assert.equal(count(f,'sessions'),before,'copied foreign cookie cannot delete original session');
 assert.equal((await f.logout(O2,B,'legacy-cookie')).status,200);assert.equal(count(f,'sessions'),before);
 const beacon=await f.logout(O2,B,two,{'Content-Type':'text/plain'});assert.equal((await result(beacon)).loggedOut,false);assert.equal(count(f,'sessions'),before);
 const duplicate=f.request(O1,'/api/auth/session','GET',null,undefined,{Cookie:`sanci9517_session=${one}; sanci9517_session=${two}`});
 assert.equal(getSessionToken(duplicate),null);assert.equal((await result(await authSessionRoute(duplicate,f.env,A))).authenticated,false);
 const explicit=await f.logout(O2,B,two);assert.equal(explicit.status,200);assert.match(explicit.headers.get('set-cookie'),/Max-Age=0/);
 assert.equal(count(f,'sessions'),before-1);assert.equal((await result(await f.session(O2,B,two))).authenticated,false);assert.equal((await result(await f.session(O1,A,one))).authenticated,true);
 assert.equal(f.db.prepare("SELECT count(*) n FROM audit_log WHERE action='auth.logout'").get().n,1);
});
test('legacy bootstrap is not tenant provisioning; simultaneous first-account requests create exactly one explicit first-site admin',async t=>{
 const f=await fixture(t,{seed:false});
 assert.equal((await f.bootstrap(O2,B,'secondary@test.invalid')).status,403);assert.equal(count(f,'users'),0);
 const [a,b]=await Promise.all([f.bootstrap(O1,A,'first@test.invalid'),f.bootstrap(O1,A,'racer@test.invalid')]);assert.deepEqual([a.status,b.status].sort(),[200,409]);
 assert.equal(count(f,'users'),1);assert.equal(count(f,'site_memberships'),1);assert.equal(count(f,'audit_log'),1);
 const grant=f.db.prepare('SELECT site_id,role,status FROM site_memberships').get();assert.deepEqual({...grant},{site_id:A,role:'admin',status:'active'});
 assert.equal((await f.bootstrap(O1,A,'later@test.invalid')).status,409);
 const missing=await fixture(t,{seed:false,installed:false});assert.equal((await missing.bootstrap(O1,A,'no-schema@test.invalid')).status,500);assert.equal(count(missing,'users'),0);
});
test('central gate covers Forms HTML and all preview aliases, including duplicate preview flags',async t=>{
 const f=await fixture(t),viewer=bearer(await f.login(O2,B));
 for(const path of ['/admin/forms','/admin/design','/admin/community','/api/admin/presentation','/api/admin/community-participation','/api/admin/managed-bot-operator/connect']){
  const req=f.request(O2,path,'GET',viewer);assert.equal((await enforceAdminTenantGate(req,f.env,B,path)).status,403);
 }
 for(const path of ['/','/index.html','/visual-page.html','/api/public/pages','/api/public/presentation','/p/mine'])assert.equal(requiredSiteRole(path,new URL(O2+path+'?preview=0&preview=1')),'editor');
 assert.equal(requiredSiteRole('/admin/login',new URL(O2+'/admin/login')),null);
});
test('versioned session namespace validates exact site and https origin without trusting headers',async()=>{
 const token=generateTenantSessionToken();const req=(origin,headers={})=>new Request(origin+'/api/auth/session',{headers});
 const first=await hashTenantSessionToken(token,A,req(O1)),second=await hashTenantSessionToken(token,B,req(O1));assert.notEqual(first,second);
 assert.notEqual(first,await hashTenantSessionToken(token,A,req(O2)));assert.equal(await hashTenantSessionToken(token,A,req(O1,{'X-Site-ID':B,'X-Forwarded-Host':'second.test'})),first);
 assert.equal(await hashTenantSessionToken(token,B,req('http://second.test')),null);assert.equal(await hashTenantSessionToken('v2.invalid',A,req(O1)),null);
 assert.equal(await hashTenantSessionToken(token,'bad\nsite',req(O1)),null);assert.ok(await hashTenantSessionToken(token,A,req('http://127.0.0.1:8080')));
});

// Native local D1 check is included in the existing WEB-013 route suite.
import './web013-tenant-native-d1.test.mjs';

test('opt-in navigation is projected only for the current host and verified membership role',async t=>{
 const f=await fixture(t),first=bearer(await f.login(O1,A)),second=bearer(await f.login(O2,B)),calls=[];
 const check=(origin,site,token)=>authSessionRoute(f.request(origin,'/api/auth/session','GET',token),f.env,site,async role=>{calls.push([site,role]);return{adminMenu:role==='admin'}});
 assert.equal((await result(await f.session(O1,A,first))).navigation,undefined);
 assert.equal((await result(await check(O1,A,first))).navigation.adminMenu,true);
 assert.equal((await result(await check(O2,B,second))).navigation.adminMenu,false);
 assert.equal((await result(await check(O2,B,first))).navigation,undefined);
 assert.equal((await result(await check(O1,A,null))).navigation,undefined);
 assert.deepEqual(calls,[[A,'admin'],[B,'viewer']]);
});

import {issue} from '../scripts/creator-invite.mjs';
import {creatorInviteRoute} from '../src/routes/auth/creator-invite.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
async function invitation(t){
 const f=await fixture(t);
 f.db.exec("DELETE FROM site_memberships WHERE site_id='site-secondary'");
 const email='invitee@test.invalid',invite=issue(B,'second.test',email);
 Object.assign(f.env,{SITE_SCOPED_SETTINGS_ENABLED:'enabled',CREATOR_INVITE:invite.config});
 const body={email,code:invite.code,password,displayName:'Second',confirm:'yes'};
 const accept=(patch={},origin=O2,headers={})=>creatorInviteRoute(f.request(origin,'/api/auth/creator-invite','POST',null,{...body,...patch},headers),f.env,B);
 return {...f,accept,invite,body};
}
test('creator invitation grants local admin once, retaining first-site isolation',async t=>{
 const f=await invitation(t);
 assert.equal(tenantAdministrationAllowed(f.env,B,'/admin/creator-invite','GET'),true);
 assert.equal(tenantAdministrationAllowed(f.env,B,'/api/auth/creator-invite','GET'),false);
 const page=await creatorInviteRoute(f.request(O2,'/admin/creator-invite'),f.env,B);
 assert.equal(page.status,200);assert.equal(page.headers.get('cache-control'),'no-store');
 assert.ok(!(await page.text()).includes(f.invite.code));
 assert.deepEqual((await Promise.all([f.accept(),f.accept()])).map(r=>r.status).sort(),[200,403]);
 const login=await f.login(O2,B,'invitee'),token=bearer(login);
 assert.equal((await result(login)).user.role,'admin');
 assert.equal((await f.login(O1,A,'invitee')).status,403);
 assert.equal((await result(await f.session(O1,A,token))).authenticated,false);
 assert.equal(f.db.prepare("SELECT role FROM users WHERE email=?").get(f.body.email).role,'viewer');
 f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-secondary'");
 assert.ok(await requireSiteGrant(f.request(O2,'/api/admin/settings','GET',token),f.env,B,'admin') instanceof Response);
 assert.equal((await f.accept()).status,403);
 assert.equal((await f.login(O1,A)).status,200);
});
test('invitation refuses ambiguous, expired, wrong-host and cross-origin requests',async t=>{
 const f=await invitation(t),n=count(f,'users');
 for(const patch of [{siteId:A},{email:'someone@test.invalid'},{confirm:'no'},{code:'x'.repeat(43)},{role:'admin'},{password:'short'}])
  assert.equal((await f.accept(patch)).status,403);
 for(const origin of [O1,ALIAS,'https://unknown.test'])assert.equal((await f.accept({},origin)).status,403);
 assert.equal((await f.accept({},O2,{Origin:O1})).status,403);
 for(const config of [undefined,f.invite.config.replace(String(f.invite.expiry),'1')]){
  f.env.CREATOR_INVITE=config;assert.equal((await f.accept()).status,403);
 }
 assert.equal(count(f,'users'),n);
});
test('invitation rechecks domain in the write and rolls back an audit failure',async t=>{
 const f=await invitation(t),n=count(f,'users');
 f.env.DB.beforeBatch=()=>f.db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='second.test'");
 assert.equal((await f.accept()).status,403);
 f.db.exec("UPDATE site_domains SET status='verified' WHERE hostname='second.test'; CREATE TRIGGER reject_invite BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
 assert.equal((await f.accept()).status,503);
 assert.equal(count(f,'users'),n);
 assert.equal(f.db.prepare("SELECT count(*) n FROM site_memberships WHERE site_id=?").get(B).n,0);
});
if(process.env.CREATOR_INVITE_BROWSER==='1')test('creator invitation through Worker and mobile Chromium',async t=>{
 const {default:worker}=await import('../src/index.ts');
 const {chromium}=await import('playwright');
 const {existsSync}=await import('node:fs');
 const f=await invitation(t);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 page.setDefaultTimeout(5000);
 const paths=[];
 await page.route('**/*',async route=>{
  const r=route.request();
  paths.push(r.url());
  const res=await worker.fetch(new Request(r.url(),{method:r.method(),headers:r.headers(),body:r.postData()}),f.env,{});
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 });
 const path='/admin/creator-invite';
 assert.equal((await page.goto(O1+path)).status(),403);
 assert.equal((await page.goto(O2+path)).status(),200);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 for(const key of ['email','displayName','password','code'])await page.locator('[name='+key+']').fill(f.body[key]);
 await page.getByRole('checkbox').check();
 await page.getByRole('button').click();
 await page.getByText('Elkészült a fiókod.',{exact:false}).waitFor();
 assert.equal((await f.login(O2,B,'invitee')).status,200);
 assert.ok(paths.every(path=>!path.includes(f.body.code)&&!path.includes(password)));
});
test('invitation cannot take over an existing user or a previously occupied site',async t=>{
 const f=await invitation(t),n=count(f,'users');
 const collision=issue(B,'second.test','shared@test.invalid');
 f.env.CREATOR_INVITE=collision.config;
 assert.equal((await f.accept({email:'SHARED@test.invalid',code:collision.code})).status,403);
 f.env.CREATOR_INVITE=f.invite.config;
 f.db.exec("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-secondary','shared','admin','revoked')");
 assert.equal((await f.accept()).status,403);
 assert.equal(count(f,'users'),n);
 assert.equal((await f.login(O1,A)).status,200);
});

test('platform summary requires an explicit principal, exact origin, current session and active first-site admin',async t=>{
 const {default:worker}=await import('../src/index.ts');
 const f=await fixture(t);
 const owner=bearer(await f.login(O1,A)),second=bearer(await f.login(O2,B));
 const read=(token=owner,origin=O1,path='/admin/platform',method='GET')=>worker.fetch(f.request(origin,path,method,token),f.env,{});
 f.env.PLATFORM_OWNER_ORIGIN=O1;
 assert.equal((await read()).status,403);
 f.env.PLATFORM_OWNER_BINDING=bytesToBase64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('platform-owner/v1:shared'))));
 const page=await read(),html=await page.text();
 assert.equal(page.status,200);assert.equal(page.headers.get('cache-control'),'private, no-store');
 assert.match(html,/Aktív webhelyek<\/dt><dd>2/);assert.match(html,/Kikapcsolva/);
 assert.doesNotMatch(html,/shared|secondary|test.invalid|Second/);
 assert.equal((await read(owner,O2)).status,403);
 assert.equal((await read(owner,'https://foreign.test')).status,421);
 assert.equal((await read(second)).status,302);
 assert.equal((await read('legacy-cookie')).status,403);
 assert.equal((await read(owner,O1,'/admin/platform?siteId=site-secondary')).status,403);
 assert.equal((await read(owner,O1,'/admin/platform','POST')).status,403);
 f.db.exec("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','secondary','admin','active')");
 const other=bearer(await f.login(O1,A,'secondary'));
 assert.equal((await read(other)).status,403);
 f.env.TWITCH_MANAGED_BOT_OPERATOR_USER_ID='secondary';
 assert.equal((await read(other)).status,403);
 f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='shared'");
 assert.equal((await read()).status,403);
});
