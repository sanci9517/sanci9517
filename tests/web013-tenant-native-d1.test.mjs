// Offline Workerd acceptance: no remote bindings, real local D1 transaction
// and actual Worker password login/settings routes (not a SQL mock).
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import worker from '../src/index.ts';
import {hashPassword,generateSalt,bytesToBase64} from '../src/core/auth/password.ts';
import assert from 'node:assert/strict';
import test from 'node:test';

test('native local Workerd D1 isolates two password-authenticated tenants and atomic writes',{timeout:30000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'tenant-native-local'}}));
 t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');
 for(const ddl of [
 "CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT)",
 "CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT)",
 "CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER,password_hash TEXT,password_salt TEXT)",
 "CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT)",
 "CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id))",
 "CREATE TABLE site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(site_id,key))",
 "CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT)"
 ])await DB.prepare(ddl).run();
 const env={DB,SITE_HOST_BINDINGS:JSON.stringify({'a.fixture.test':'a','b.fixture.test':'b'}),SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled'};
 const tokens={};
 for(const site of ['a','b']){
  const salt=generateSalt(),password='local-synthetic-only-'+site;
  const hash=await hashPassword(password,salt);
  await DB.batch([
   DB.prepare("INSERT INTO sites VALUES (?,?,'active')").bind(site,'Tenant '+site),
   DB.prepare("INSERT INTO site_domains VALUES (?,?,'verified','2026-01-01')").bind(site+'.fixture.test',site),
   DB.prepare("INSERT INTO users VALUES (?,?,?,'viewer',1,?,?)").bind(site,site+'@fixture.test','Synthetic '+site,hash,bytesToBase64(salt)),
   DB.prepare("INSERT INTO site_memberships VALUES (?,?,'admin','active')").bind(site,site)
  ]);
  const origin='https://'+site+'.fixture.test';
  const login=await worker.fetch(new Request(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:site+'@fixture.test',password})}),env,{});
  assert.equal(login.status,200,await login.clone().text());
  tokens[site]=login.headers.get('Set-Cookie').split(';')[0];
  const settings=await worker.fetch(new Request(origin+'/api/admin/settings',{method:'PUT',headers:{Origin:origin,Cookie:tokens[site],'Content-Type':'application/json'},body:JSON.stringify({siteName:'Own '+site,tagline:'local'})}),env,{});
  assert.equal(settings.status,200,await settings.clone().text());
 }
 for(const site of ['a','b']){
  const origin='https://'+site+'.fixture.test';
  const own=await worker.fetch(new Request(origin+'/api/admin/settings',{headers:{Cookie:tokens[site]}}),env,{});
  assert.equal((await own.json()).data.siteName,'Own '+site);
  const copied=await worker.fetch(new Request(origin+'/api/admin/settings',{headers:{Cookie:tokens[site==='a'?'b':'a']}}),env,{});
  assert.equal(copied.status,401);
 }
 const rows=await DB.prepare('SELECT count(*) n FROM audit_log').first();assert.equal(rows.n,4);
});
